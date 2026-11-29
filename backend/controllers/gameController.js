const crypto = require('crypto');
const mongoose = require('mongoose');
const Game = require('../models/Game');
const User = require('../models/User');
const { themes, findTheme, inSeason, publicTheme, hintFor } = require('../data/themes');

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I mix-ups
const CODE_LENGTH = 5;
const MODES = ['in-person', 'virtual'];
const MAX_MESSAGES = 100; // chat lines kept per game (older ones drop off)
const CLUE_MAX = 40;      // a clue is a word or a short phrase
const CHAT_MAX = 200;

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const sameId = (a, b) => a != null && b != null && String(a) === String(b);
const randomItem = (list) => list[crypto.randomInt(list.length)];

const makeCode = () => {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += randomItem(CODE_LETTERS);
    return code;
};

// Fisher-Yates shuffle with a secure random source: every turn order is equally likely.
const shuffle = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

// Trim typed text and check its length. Line breaks become spaces.
const cleanText = (text, max, what) => {
    const clean = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
    if (!clean) throw new HttpError(400, `Please type a ${what}.`);
    if (clean.length > max) throw new HttpError(400, `A ${what} can be at most ${max} characters.`);
    return clean;
};

const cleanNickname = async (nickname, userId) => {
    let name = typeof nickname === 'string' ? nickname.trim() : '';
    if (!name) {
        const user = await User.findById(userId).select('firstName');
        name = user ? user.firstName : '';
    }
    if (!name) throw new HttpError(400, 'Please enter a nickname.');
    if (name.length > 20) throw new HttpError(400, 'Nicknames can be at most 20 characters.');
    return name;
};

const findPlayer = (game, userId) => game.players.find((p) => sameId(p.userId, userId));

// ---- Virtual mode helpers ----
const isVirtual = (game) => game.mode === 'virtual';

// Add a line to the chat. player = who said it (null for a game note).
const addMessage = (game, kind, player, text) => {
    game.messageSeq += 1;
    game.messages.push({
        seq: game.messageSeq,
        kind,
        userId: player ? player.userId : null,
        nickname: player ? player.nickname : null,
        text,
        round: game.round
    });
    if (game.messages.length > MAX_MESSAGES) {
        game.messages = game.messages.slice(-MAX_MESSAGES);
    }
};

// The turn that's up now, or null when every player has had a turn.
// No turn is up until everyone is ready (see /ready and /clues/start).
const currentTurn = (game) => (game.cluesStarted ? game.turns[game.turnIndex] || null : null);
const cluesDone = (game) => game.cluesStarted && game.turnIndex >= game.turns.length;
const allReady = (game) => game.players.every((p) => p.ready);
const beginClues = (game) => {
    game.cluesStarted = true;
    const first = game.turns[0] && findPlayer(game, game.turns[0].userId);
    addMessage(game, 'system', null, `Everyone has seen their word. ${first ? first.nickname : 'The first player'} goes first.`);
};


const requireMember = (game, userId) => {
    const player = findPlayer(game, userId);
    if (!player) throw new HttpError(403, 'You are not in this game.');
    return player;
};

const requireHost = (game, userId) => {
    requireMember(game, userId);
    if (!sameId(game.hostId, userId)) throw new HttpError(403, 'Only the host can do that.');
};

const requireStatus = (game, ...allowed) => {
    if (!allowed.includes(game.status)) {
        throw new HttpError(409, `That can't be done right now (game is in "${game.status}").`);
    }
};

// Load a game, apply `change`, and save. If someone else changed the same game
// in between, the save is rejected (optimistic concurrency) and we retry with
// fresh data, so simultaneous votes or joins never overwrite each other.
const mutate = async (code, change) => {
    for (let attempt = 0; attempt < 6; attempt++) {
        const game = await Game.findOne({ code: String(code).toUpperCase() });
        if (!game) throw new HttpError(404, 'No game with that code.');
        const result = await change(game);
        if (result === 'deleted') return null;
        try {
            await game.save();
            return game;
        } catch (error) {
            if (error instanceof mongoose.Error.VersionError) continue;
            throw error;
        }
    }
    throw new HttpError(503, 'The game is busy. Please try again.');
};

// Count votes, decide whether the impostor was caught, and award points.
// Impostor escapes: +2 for the impostor. Impostor caught: +1 for everyone
// who voted for them.
const finishRound = (game) => {
    const tally = new Map();
    for (const p of game.players) {
        if (p.vote) tally.set(String(p.vote), (tally.get(String(p.vote)) || 0) + 1);
    }

    const most = Math.max(0, ...tally.values());
    const leaders = [...tally.entries()].filter(([, n]) => n === most && n > 0).map(([id]) => id);
    const caught = leaders.length === 1 && sameId(leaders[0], game.impostorId);

    for (const p of game.players) {
        if (caught && sameId(p.vote, game.impostorId)) p.score += 1;
        if (!caught && sameId(p.userId, game.impostorId)) p.score += 2;
    }

    game.lastResult = {
        impostorId: game.impostorId,
        word: game.word,
        hint: game.hintsEnabled ? game.hint : null,
        caught,
        tally
    };
    game.status = 'results';
};

const allVoted = (game) => game.players.every((p) => p.vote != null);

const resetRound = (game) => {
    game.status = 'lobby';
    game.word = null;
    game.hint = null;
    game.impostorId = null;
    game.turns = [];
    game.turnIndex = 0;
    game.cluesStarted = false;
    game.cluePass = 1;
    game.players.forEach((p) => { p.vote = null; p.ready = false; });
};

// What one player is allowed to see. Nobody learns the impostor or the word
// they shouldn't know until the results.
const viewFor = (game, userId) => {
    const me = requireMember(game, userId);
    const inRound = game.status === 'reveal' || game.status === 'voting';
    const isImpostor = inRound && sameId(game.impostorId, userId);
    const theme = findTheme(game.theme);
    const isHost = sameId(game.hostId, userId);
    const nameOf = (id) => {
        const p = findPlayer(game, id);
        return p ? p.nickname : 'Someone who left';
    };

    let result = null;
    if (game.status === 'results' && game.lastResult) {
        const r = game.lastResult;
        result = {
            impostorId: r.impostorId,
            impostorNickname: nameOf(r.impostorId),
            word: r.word,
            // Shown to everyone once the round is over
            hint: r.hint || null,
            caught: r.caught,
            votes: game.players.map((p) => ({
                userId: p.userId,
                nickname: p.nickname,
                votes: (r.tally && r.tally.get(String(p.userId))) || 0,
                votedFor: p.vote
            })).sort((a, b) => b.votes - a.votes)
        };
    }

    // Virtual mode: the turn order with each player's clue. Shown during the
    // round and the results, so the voting screen can list the clues.
    let turn = null;
    if (isVirtual(game) && game.status !== 'lobby' && game.turns.length > 0) {
        const up = game.status === 'reveal' ? currentTurn(game) : null;
        turn = {
            // false while players are still looking at their words
            started: game.cluesStarted || game.status !== 'reveal',
            pass: game.cluePass,
            currentUserId: up ? up.userId : null,
            done: cluesDone(game) || game.status !== 'reveal',
            order: game.turns.map((t, i) => {
                const p = findPlayer(game, t.userId);
                return {
                    userId: t.userId,
                    nickname: nameOf(t.userId),
                    clue: t.clue,
                    skipped: t.skipped,
                    earlier: t.earlier,
                    ready: p ? p.ready : false,
                    isCurrent: !!up && i === game.turnIndex
                };
            })
        };
    }

    return {
        code: game.code,
        status: game.status,
        round: game.round,
        theme: theme ? publicTheme(theme) : { id: game.theme, name: game.theme },
        hostId: game.hostId,
        // Settings the host controls. Everyone can see them, so the players know
        // whether the impostor got a hint this round.
        settings: { hints: game.hintsEnabled, mode: game.mode },
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        players: game.players.map((p) => ({
            userId: p.userId,
            nickname: p.nickname,
            score: p.score,
            isHost: sameId(p.userId, game.hostId),
            hasVoted: game.status === 'voting' ? p.vote != null : undefined
        })),
        you: {
            userId: me.userId,
            nickname: me.nickname,
            isHost,
            isImpostor,
            // The impostor gets no word, only the theme.
            word: inRound && !isImpostor ? game.word : null,
            // Only the impostor gets the hint, and only when the host has hints on.
            hint: isImpostor && game.hintsEnabled ? game.hint : null,
            vote: game.status === 'voting' || game.status === 'results' ? me.vote : null
        },
        turn,
        // The chat (virtual mode only). Everyone sees the same lines; nothing
        // secret is ever put in it.
        messages: isVirtual(game)
            ? game.messages.map((m) => ({
                seq: m.seq, kind: m.kind, userId: m.userId, nickname: m.nickname,
                text: m.text, round: m.round, at: m.at
            }))
            : [],
        canStart: isHost && ['lobby', 'results'].includes(game.status) && game.players.length >= MIN_PLAYERS,
        result,
        updatedAt: game.updatedAt
    };
};

const handle = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({ message: error.message });
        }
        console.error(error);
        return res.status(500).json({ message: 'Server error.' });
    }
};

// GET /api/themes
const listThemes = handle(async (req, res) => {
    const now = new Date();
    res.json({
        themes: themes.map((t) => publicTheme(t, now)),
        featured: inSeason(now).map((t) => t.id)
    });
});

// POST /api/games  { theme, nickname }
const createGame = handle(async (req, res) => {
    const themeId = req.body.theme || 'classic';
    if (!findTheme(themeId)) throw new HttpError(400, 'Unknown theme.');
    const nickname = await cleanNickname(req.body.nickname, req.userId);

    for (let attempt = 0; attempt < 10; attempt++) {
        try {
            const game = await Game.create({
                code: makeCode(),
                hostId: req.userId,
                theme: themeId,
                players: [{ userId: req.userId, nickname }]
            });
            return res.status(201).json(viewFor(game, req.userId));
        } catch (error) {
            if (error.code !== 11000) throw error; // code already taken: try another
        }
    }
    throw new HttpError(503, 'Could not create a game. Please try again.');
});

// POST /api/games/join  { code, nickname }
const joinGame = handle(async (req, res) => {
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    if (!code) throw new HttpError(400, 'Please enter a room code.');
    const nickname = await cleanNickname(req.body.nickname, req.userId);

    const game = await mutate(code, (g) => {
        if (findPlayer(g, req.userId)) return; // already in: just rejoin
        requireStatus(g, 'lobby', 'results');
        if (g.players.length >= MAX_PLAYERS) throw new HttpError(409, 'This game is full.');
        if (g.players.some((p) => p.nickname.toLowerCase() === nickname.toLowerCase())) {
            throw new HttpError(409, 'Someone in this game already has that nickname.');
        }
        g.players.push({ userId: req.userId, nickname });
    });
    res.json(viewFor(game, req.userId));
});

// GET /api/games/:code
const getGame = handle(async (req, res) => {
    const game = await Game.findOne({ code: String(req.params.code).toUpperCase() });
    if (!game) throw new HttpError(404, 'No game with that code.');
    res.json(viewFor(game, req.userId));
});

// PUT /api/games/:code/theme  { theme }   (host, between rounds)
const setTheme = handle(async (req, res) => {
    if (!findTheme(req.body.theme)) throw new HttpError(400, 'Unknown theme.');
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireStatus(g, 'lobby', 'results');
        if (g.theme !== req.body.theme) {
            g.theme = req.body.theme;
            g.usedWords = [];
        }
    });
    res.json(viewFor(game, req.userId));
});

// PUT /api/games/:code/settings  { hints, mode }   (host, between rounds)
// Only the fields that are sent are changed.
const updateSettings = handle(async (req, res) => {
    const { hints, mode } = req.body;
    if (hints !== undefined && typeof hints !== 'boolean') {
        throw new HttpError(400, 'hints must be true or false.');
    }
    if (mode !== undefined && !MODES.includes(mode)) {
        throw new HttpError(400, 'mode must be "in-person" or "virtual".');
    }
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireStatus(g, 'lobby', 'results');
        if (hints !== undefined) g.hintsEnabled = hints;
        if (mode !== undefined && mode !== g.mode) {
            g.mode = mode;
            if (mode === 'virtual') addMessage(g, 'system', null, 'The host switched to virtual mode.');
        }
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/start   (host) — starts the first or the next round
const startRound = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireStatus(g, 'lobby', 'results');
        if (g.players.length < MIN_PLAYERS) {
            throw new HttpError(409, `You need at least ${MIN_PLAYERS} players to start.`);
        }

        const words = findTheme(g.theme).words;
        let unused = words.filter((w) => !g.usedWords.includes(w));
        if (unused.length === 0) {
            g.usedWords = [];
            unused = words;
        }
        g.word = randomItem(unused);
        // Save this word's hint with the round (see data/themes.js). If a word
        // has no hint, the impostor is told there's no hint this round.
        g.hint = hintFor(g.theme, g.word);
        g.usedWords.push(g.word);
        g.impostorId = randomItem(g.players).userId;
        g.players.forEach((p) => { p.vote = null; });
        g.lastResult = null;
        g.round += 1;
        g.status = 'reveal';

        // Virtual mode: deal a random turn order for typing clues.
        g.turns = isVirtual(g) ? shuffle(g.players).map((p) => ({ userId: p.userId })) : [];
        g.turnIndex = 0;
        // Everyone gets to look at their word first: turns wait for Ready.
        g.cluesStarted = false;
        g.cluePass = 1;
        g.players.forEach((p) => { p.ready = false; });
        if (isVirtual(g)) addMessage(g, 'system', null, `Round ${g.round} started. Look at your word, then tap Ready.`);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/voting   (host) — clues are done, open the vote
const openVoting = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireStatus(g, 'reveal');
        if (isVirtual(g) && !cluesDone(g)) {
            throw new HttpError(409, "Not everyone has given a clue yet. Wait, or skip whoever isn't answering.");
        }
        g.status = 'voting';
        if (isVirtual(g)) addMessage(g, 'system', null, 'Voting is open.');
    });
    res.json(viewFor(game, req.userId));
});

// The virtual-mode actions below all need a round in its clue phase.
const requireVirtualRound = (g) => {
    requireStatus(g, 'reveal');
    if (!isVirtual(g)) throw new HttpError(409, 'Clues are given out loud in this game.');
};

// POST /api/games/:code/ready   (any player, virtual mode) — "I've seen my word"
// When the last player is ready, the first turn begins.
const markReady = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        const me = requireMember(g, req.userId);
        requireVirtualRound(g);
        if (g.cluesStarted || me.ready) return; // nothing to do (a second tap is fine)
        me.ready = true;
        if (allReady(g)) beginClues(g);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/clues/start   (host, virtual mode) — start turns without
// waiting for everyone to tap Ready (for a player who stepped away)
const startClues = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireVirtualRound(g);
        if (!g.cluesStarted) beginClues(g);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/clues/again   (host, virtual mode) — after every turn,
// one more pass of clues in the same order. Earlier clues stay visible.
const anotherPass = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireVirtualRound(g);
        if (!cluesDone(g)) throw new HttpError(409, 'Wait until everyone has had a turn.');
        g.turns.forEach((t) => {
            t.earlier.push(t.clue); // null when they were skipped
            t.clue = null;
            t.skipped = false;
        });
        g.turnIndex = 0;
        g.cluePass += 1;
        const first = g.turns[0] && findPlayer(g, g.turns[0].userId);
        addMessage(g, 'system', null, `Clue round ${g.cluePass}. ${first ? first.nickname : 'The first player'} goes first.`);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/clue  { text }   (virtual mode, the player whose turn it is)
const giveClue = handle(async (req, res) => {
    const text = cleanText(req.body.text, CLUE_MAX, 'clue');
    const game = await mutate(req.params.code, (g) => {
        requireMember(g, req.userId);
        requireVirtualRound(g);
        const turn = currentTurn(g);
        if (!turn || !sameId(turn.userId, req.userId)) throw new HttpError(409, "It's not your turn.");
        // Players who know the word can't just type it. The impostor is never
        // told "that's the word", or they could find it by guessing.
        const isImpostor = sameId(g.impostorId, req.userId);
        if (!isImpostor && text.toLowerCase().includes(g.word.toLowerCase())) {
            throw new HttpError(400, "Your clue can't contain the secret word.");
        }
        // The clue goes in this round's clue list (game.turns), not the chat,
        // so the chat stays free for discussion.
        turn.clue = text;
        g.turnIndex += 1;
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/skip  { userId }   (host, virtual mode)
// Skips a player who isn't answering. userId is the player the host saw on
// their screen, so two quick taps can't skip two people.
const skipTurn = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireVirtualRound(g);
        const turn = currentTurn(g);
        if (!turn) throw new HttpError(409, g.cluesStarted ? 'Everyone has already had a turn.' : 'Turns start once everyone is ready.');
        if (req.body.userId && !sameId(turn.userId, req.body.userId)) {
            throw new HttpError(409, 'That player already had their turn.');
        }
        turn.skipped = true;
        g.turnIndex += 1;
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/chat  { text }   (any player, virtual mode, any time)
const sendChat = handle(async (req, res) => {
    const text = cleanText(req.body.text, CHAT_MAX, 'message');
    const game = await mutate(req.params.code, (g) => {
        const me = requireMember(g, req.userId);
        if (!isVirtual(g)) throw new HttpError(409, 'Chat is only on in virtual mode.');
        addMessage(g, 'chat', me, text);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/vote  { targetId }
const castVote = handle(async (req, res) => {
    const { targetId } = req.body;
    const game = await mutate(req.params.code, (g) => {
        const me = requireMember(g, req.userId);
        requireStatus(g, 'voting');
        if (!findPlayer(g, targetId)) throw new HttpError(400, 'That player is not in this game.');
        if (sameId(targetId, req.userId)) throw new HttpError(400, "You can't vote for yourself.");
        me.vote = targetId;
        if (allVoted(g)) finishRound(g);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/finish   (host) — end the vote without waiting for everyone
const finishVoting = handle(async (req, res) => {
    const game = await mutate(req.params.code, (g) => {
        requireHost(g, req.userId);
        requireStatus(g, 'voting');
        finishRound(g);
    });
    res.json(viewFor(game, req.userId));
});

// POST /api/games/:code/leave
const leaveGame = handle(async (req, res) => {
    const game = await mutate(req.params.code, async (g) => {
        const me = requireMember(g, req.userId);
        g.players = g.players.filter((p) => !sameId(p.userId, req.userId));

        // Virtual mode: take them out of the turn order. If their turn was
        // already over, everyone after them moves up one place.
        const at = g.turns.findIndex((t) => sameId(t.userId, req.userId));
        if (at !== -1) {
            g.turns.splice(at, 1);
            if (at < g.turnIndex) g.turnIndex -= 1;
        }

        if (g.players.length === 0) {
            await Game.deleteOne({ _id: g._id });
            return 'deleted';
        }
        if (sameId(g.hostId, req.userId)) g.hostId = g.players[0].userId;

        // Votes for the person who left don't count any more.
        g.players.forEach((p) => { if (sameId(p.vote, req.userId)) p.vote = null; });

        const inRound = g.status === 'reveal' || g.status === 'voting';
        if (inRound && (g.players.length < MIN_PLAYERS || sameId(g.impostorId, req.userId))) {
            resetRound(g); // round can't continue: back to the lobby
        } else if (g.status === 'reveal' && isVirtual(g) && !g.cluesStarted && allReady(g)) {
            beginClues(g); // they were the last one we were waiting for
        } else if (g.status === 'voting' && allVoted(g)) {
            finishRound(g);
        }

        // Virtual mode: tell the chat.
        if (isVirtual(g)) {
            const stopped = inRound && g.status === 'lobby' ? ' The round was stopped.' : '';
            addMessage(g, 'system', null, `${me.nickname} left the game.${stopped}`);
        }
    });
    res.json({ message: game ? 'You left the game.' : 'You left, and the empty game was closed.' });
});

module.exports = {
    listThemes, createGame, joinGame, getGame, setTheme, updateSettings,
    startRound, openVoting, markReady, startClues, anotherPass, giveClue, skipTurn, sendChat,
    castVote, finishVoting, leaveGame
};
