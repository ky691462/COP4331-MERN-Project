// Route tests (Node's built-in test runner + Supertest) against a real MongoDB
// test database. Run with: npm test
// (uses MONGO_TEST_URI, default mongodb://127.0.0.1:27017/impostor_test)

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
delete process.env.BREVO_API_KEY; // never send real email from tests

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const { sent } = require('../services/mailer');
const User = require('../models/User');
const Game = require('../models/Game');
const { hintFor } = require('../data/themes');

const MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/impostor_test';
const PASSWORD = 'Secret#123';

before(async () => {
    await mongoose.connect(MONGO_URI);
    await mongoose.connection.db.dropDatabase();
    await User.init();
    await Game.init();
});

after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
});

const tokenFromLastEmail = (to, path) => {
    const email = [...sent].reverse().find((e) => e.to === to && e.text.includes(path));
    return email.text.match(/token=([a-f0-9]+)/)[1];
};

// Register, click the emailed link, log in. Returns the JWT.
const signUp = async (firstName) => {
    const email = `${firstName.toLowerCase()}@example.com`;
    await request(app).post('/api/register')
        .send({ firstName, lastName: 'Test', email, password: PASSWORD }).expect(201);
    await request(app).post('/api/verify-email')
        .send({ token: tokenFromLastEmail(email, '/verify') }).expect(200);
    const res = await request(app).post('/api/login').send({ email, password: PASSWORD }).expect(200);
    return { token: res.body.token, id: res.body.user.id, email };
};

const as = (user) => ({ Authorization: `Bearer ${user.token}` });

describe('auth and email verification', () => {
    test('rejects weak passwords', async () => {
        const res = await request(app).post('/api/register')
            .send({ firstName: 'Weak', lastName: 'Pw', email: 'weak@example.com', password: 'password' });
        assert.equal(res.status, 400);
    });

    test('cannot log in before verifying, can after', async () => {
        const email = 'new@example.com';
        await request(app).post('/api/register')
            .send({ firstName: 'New', lastName: 'User', email, password: PASSWORD }).expect(201);

        const blocked = await request(app).post('/api/login').send({ email, password: PASSWORD });
        assert.equal(blocked.status, 403);
        assert.equal(blocked.body.needsVerification, true);

        await request(app).post('/api/verify-email').send({ token: 'nope' }).expect(400);
        await request(app).post('/api/verify-email')
            .send({ token: tokenFromLastEmail(email, '/verify') }).expect(200);
        await request(app).post('/api/login').send({ email, password: PASSWORD }).expect(200);
    });

    test('the API answers at the root (health check)', async () => {
        const res = await request(app).get('/').expect(200);
        assert.match(res.body.message, /running/);
    });

    test('a wrong login gets the same generic failure for a bad password or an unknown email', async () => {
        await request(app).post('/api/login').send({ email: 'new@example.com' }).expect(400);
        const badPassword = await request(app).post('/api/login')
            .send({ email: 'new@example.com', password: 'Wrong#999' }).expect(401);
        const noAccount = await request(app).post('/api/login')
            .send({ email: 'nobody@example.com', password: PASSWORD }).expect(401);
        assert.equal(badPassword.body.message, noAccount.body.message);
        assert.equal(badPassword.body.token, undefined);
    });

    test('resend verification: new link works, old link stops, same answer for anyone', async () => {
        const email = 'late@example.com';
        await request(app).post('/api/register')
            .send({ firstName: 'Late', lastName: 'User', email, password: PASSWORD }).expect(201);
        const oldToken = tokenFromLastEmail(email, '/verify');

        await request(app).post('/api/resend-verification').send({}).expect(400);
        const res = await request(app).post('/api/resend-verification').send({ email: 'LATE@example.com' }).expect(200);
        const newToken = tokenFromLastEmail(email, '/verify');
        assert.notEqual(newToken, oldToken);

        // Unknown email gets the same reply and no email, so nobody can probe for accounts
        const before = sent.length;
        const unknown = await request(app).post('/api/resend-verification')
            .send({ email: 'ghost@example.com' }).expect(200);
        assert.equal(unknown.body.message, res.body.message);
        assert.equal(sent.length, before);

        await request(app).post('/api/verify-email').send({ token: oldToken }).expect(400);
        await request(app).post('/api/verify-email').send({ token: newToken }).expect(200);
        await request(app).post('/api/login').send({ email, password: PASSWORD }).expect(200);

        // Already verified: still 200, but no new email is sent
        const count = sent.length;
        await request(app).post('/api/resend-verification').send({ email }).expect(200);
        assert.equal(sent.length, count);
    });

    test('duplicate email is rejected', async () => {
        await request(app).post('/api/register')
            .send({ firstName: 'New', lastName: 'User', email: 'NEW@example.com', password: PASSWORD })
            .expect(409);
    });

    test('password reset by email', async () => {
        const email = 'new@example.com';
        await request(app).post('/api/forgot-password').send({ email }).expect(200);
        const token = tokenFromLastEmail(email, '/reset-password');
        await request(app).post('/api/reset-password').send({ token, password: 'NewPass#456' }).expect(200);
        await request(app).post('/api/reset-password').send({ token, password: 'NewPass#456' }).expect(400);
        await request(app).post('/api/login').send({ email, password: 'NewPass#456' }).expect(200);
    });

    test('game routes need a login', async () => {
        await request(app).post('/api/games').send({ theme: 'animals' }).expect(401);
    });
});

describe('a full game', () => {
    let host, ana, ben, cal, code;

    before(async () => {
        host = await signUp('Hosty');
        ana = await signUp('Ana');
        ben = await signUp('Ben');
        cal = await signUp('Cal');
    });

    test('themes list includes holidays and general themes', async () => {
        const res = await request(app).get('/api/themes').expect(200);
        const ids = res.body.themes.map((t) => t.id);
        ['animals', 'halloween', 'winter-holidays'].forEach((id) => assert.ok(ids.includes(id)));
        assert.equal(res.body.themes[0].words, undefined); // words stay secret
        assert.equal(res.body.themes[0].hints, undefined); // hints stay secret too
        ['at-home', 'tech', 'music', 'college'].forEach((id) => assert.ok(ids.includes(id)));
    });

    test('every word in every theme has its own hint', () => {
        const { themes, hintFor } = require('../data/themes');
        for (const t of themes) {
            assert.ok(t.words.length >= 30, `${t.id} has at least 30 words`);
            assert.equal(new Set(t.words).size, t.words.length, `${t.id} has no repeated words`);
            for (const w of t.words) {
                assert.equal(typeof w, 'string');
                const hint = hintFor(t.id, w);
                assert.ok(hint, `${t.id}: "${w}" has a hint`);
                assert.ok(!hint.toLowerCase().includes(w.toLowerCase()), `${t.id}: hint for "${w}" doesn't give it away`);
            }
        }
        assert.equal(hintFor('nope', 'Pizza'), null);
    });

    test('host creates a themed lobby', async () => {
        const res = await request(app).post('/api/games').set(as(host))
            .send({ theme: 'halloween', nickname: 'Host' }).expect(201);
        code = res.body.code;
        assert.equal(res.body.theme.id, 'halloween');
        assert.equal(res.body.theme.kind, 'holiday');
        assert.equal(res.body.you.isHost, true);
        assert.equal(res.body.canStart, false);
        assert.equal(res.body.settings.hints, true); // hints are on by default
    });

    test('unknown theme is rejected', async () => {
        await request(app).post('/api/games').set(as(host)).send({ theme: 'nope' }).expect(400);
    });

    test('cannot start with fewer than 3 players', async () => {
        await request(app).post(`/api/games/${code}/start`).set(as(host)).expect(409);
    });

    test('players join (code is case-insensitive) and nicknames must be unique', async () => {
        await request(app).post('/api/games/join').set(as(ana))
            .send({ code: code.toLowerCase(), nickname: 'Ana' }).expect(200);
        await request(app).post('/api/games/join').set(as(ben))
            .send({ code, nickname: 'ana' }).expect(409);
        const res = await request(app).post('/api/games/join').set(as(ben))
            .send({ code, nickname: 'Ben' }).expect(200);
        assert.equal(res.body.players.length, 3);
        await request(app).post('/api/games/join').set(as(host)).send({ code: 'ZZZZZ' }).expect(404);
    });

    test('only the host can change the theme or start', async () => {
        await request(app).put(`/api/games/${code}/theme`).set(as(ana)).send({ theme: 'animals' }).expect(403);
        await request(app).post(`/api/games/${code}/start`).set(as(ana)).expect(403);
        const res = await request(app).put(`/api/games/${code}/theme`).set(as(host))
            .send({ theme: 'animals' }).expect(200);
        assert.equal(res.body.theme.id, 'animals');
    });

    let impostor, hint;
    test('starting deals one impostor and the same word to everyone else', async () => {
        await request(app).post(`/api/games/${code}/start`).set(as(host)).expect(200);

        const views = await Promise.all([host, ana, ben].map((u) =>
            request(app).get(`/api/games/${code}`).set(as(u)).expect(200)));
        const impostors = views.filter((v) => v.body.you.isImpostor);
        const crew = views.filter((v) => !v.body.you.isImpostor);

        assert.equal(impostors.length, 1);
        assert.equal(impostors[0].body.you.word, null);
        assert.equal(new Set(crew.map((v) => v.body.you.word)).size, 1);
        assert.ok(crew[0].body.you.word);
        views.forEach((v) => assert.equal(v.body.status, 'reveal'));

        impostor = [host, ana, ben].find((u) => u.id === impostors[0].body.you.userId);

        // Hints: only the impostor gets one, and it's the hint for this word.
        const word = crew[0].body.you.word;
        hint = impostors[0].body.you.hint;
        assert.equal(hint, hintFor('animals', word));
        assert.ok(hint);
        crew.forEach((v) => assert.equal(v.body.you.hint, null));
        views.forEach((v) => assert.equal(v.body.settings.hints, true));
    });

    test('hint settings: host only, true/false only, not during a round', async () => {
        await request(app).put(`/api/games/${code}/settings`).set(as(ana)).send({ hints: false }).expect(403);
        await request(app).put(`/api/games/${code}/settings`).set(as(host)).send({ hints: 'no' }).expect(400);
        await request(app).put(`/api/games/${code}/settings`).set(as(host)).send({ hints: false }).expect(409);
    });

    test('nobody can join mid-round', async () => {
        await request(app).post('/api/games/join').set(as(cal)).send({ code, nickname: 'Cal' }).expect(409);
    });

    test('voting: no self votes, simultaneous votes all count, results reveal the impostor', async () => {
        await request(app).post(`/api/games/${code}/vote`).set(as(host))
            .send({ targetId: ana.id }).expect(409); // voting not open yet
        await request(app).post(`/api/games/${code}/voting`).set(as(host)).expect(200);
        await request(app).post(`/api/games/${code}/vote`).set(as(host))
            .send({ targetId: host.id }).expect(400);

        // Everyone except the impostor votes for the impostor; the impostor
        // votes for someone else. All at the same moment.
        const voters = [host, ana, ben];
        const target = (u) => (u === impostor ? voters.find((v) => v !== impostor) : impostor);
        await Promise.all(voters.map((u) =>
            request(app).post(`/api/games/${code}/vote`).set(as(u)).send({ targetId: target(u).id }).expect(200)));

        const res = await request(app).get(`/api/games/${code}`).set(as(ana)).expect(200);
        assert.equal(res.body.status, 'results');
        assert.equal(res.body.result.caught, true);
        assert.equal(res.body.result.impostorId, impostor.id);
        assert.equal(res.body.result.hint, hint); // everyone sees the hint once it's over
        assert.equal(res.body.result.votes[0].votes, 2);
        const scores = Object.fromEntries(res.body.players.map((p) => [p.userId, p.score]));
        assert.equal(scores[impostor.id], 0);
        voters.filter((u) => u !== impostor).forEach((u) => assert.equal(scores[u.id], 1));
    });

    test('host turns hints off between rounds', async () => {
        const res = await request(app).put(`/api/games/${code}/settings`).set(as(host))
            .send({ hints: false }).expect(200);
        assert.equal(res.body.settings.hints, false);
        assert.equal(res.body.status, 'results');
    });

    test('someone can join between rounds and the next round starts with no hint', async () => {
        await request(app).post('/api/games/join').set(as(cal)).send({ code, nickname: 'Cal' }).expect(200);
        const res = await request(app).post(`/api/games/${code}/start`).set(as(host)).expect(200);
        assert.equal(res.body.round, 2);
        assert.equal(res.body.result, null);

        const views = await Promise.all([host, ana, ben, cal].map((u) =>
            request(app).get(`/api/games/${code}`).set(as(u)).expect(200)));
        assert.equal(views.filter((v) => v.body.you.isImpostor).length, 1);
        views.forEach((v) => {
            assert.equal(v.body.you.hint, null);
            assert.equal(v.body.settings.hints, false);
        });
    });

    test('host can end voting early; a tie means the impostor escapes', async () => {
        await request(app).post(`/api/games/${code}/voting`).set(as(host)).expect(200);
        const res = await request(app).post(`/api/games/${code}/finish`).set(as(host)).expect(200);
        assert.equal(res.body.status, 'results');
        assert.equal(res.body.result.caught, false);
        assert.equal(res.body.result.hint, null); // hints were off this round
    });

    test('host leaving hands the game to someone else', async () => {
        await request(app).post(`/api/games/${code}/leave`).set(as(host)).expect(200);
        const res = await request(app).get(`/api/games/${code}`).set(as(ana)).expect(200);
        assert.equal(res.body.players.length, 3);
        assert.equal(res.body.hostId, ana.id);
        await request(app).get(`/api/games/${code}`).set(as(host)).expect(403);
    });

    test('the game is deleted when everyone leaves', async () => {
        for (const u of [ana, ben, cal]) {
            await request(app).post(`/api/games/${code}/leave`).set(as(u)).expect(200);
        }
        await request(app).get(`/api/games/${code}`).set(as(ana)).expect(404);
    });
});

describe('virtual mode', () => {
    let host, p1, p2, p3, code;
    const get = (u) => request(app).get(`/api/games/${code}`).set(as(u)).expect(200).then((r) => r.body);
    const users = () => [host, p1, p2, p3];
    const byId = (id) => users().find((u) => u.id === id);

    before(async () => {
        host = await signUp('Vera');
        p1 = await signUp('Wes');
        p2 = await signUp('Xan');
        p3 = await signUp('Yui');
        const res = await request(app).post('/api/games').set(as(host))
            .send({ theme: 'animals', nickname: 'Vera' }).expect(201);
        code = res.body.code;
        for (const [u, nickname] of [[p1, 'Wes'], [p2, 'Xan']]) {
            await request(app).post('/api/games/join').set(as(u)).send({ code, nickname }).expect(200);
        }
    });

    test('games start in person, with no chat', async () => {
        const g = await get(host);
        assert.equal(g.settings.mode, 'in-person');
        assert.deepEqual(g.messages, []);
        assert.equal(g.turn, null);
        await request(app).post(`/api/games/${code}/chat`).set(as(p1)).send({ text: 'hi' }).expect(409);
    });

    test('mode setting: host only, valid values only', async () => {
        await request(app).put(`/api/games/${code}/settings`).set(as(p1)).send({ mode: 'virtual' }).expect(403);
        await request(app).put(`/api/games/${code}/settings`).set(as(host)).send({ mode: 'online' }).expect(400);
        const res = await request(app).put(`/api/games/${code}/settings`).set(as(host))
            .send({ mode: 'virtual' }).expect(200);
        assert.equal(res.body.settings.mode, 'virtual');
        assert.equal(res.body.settings.hints, true); // other settings untouched
    });

    test('free chat works in the lobby, and text is checked', async () => {
        await request(app).post(`/api/games/${code}/chat`).set(as(p1)).send({ text: '   ' }).expect(400);
        await request(app).post(`/api/games/${code}/chat`).set(as(p1)).send({ text: 'x'.repeat(201) }).expect(400);
        const res = await request(app).post(`/api/games/${code}/chat`).set(as(p1))
            .send({ text: '  hello\n everyone ' }).expect(200);
        const last = res.body.messages.at(-1);
        assert.equal(last.kind, 'chat');
        assert.equal(last.nickname, 'Wes');
        assert.equal(last.text, 'hello everyone');
        await request(app).post(`/api/games/${code}/chat`).set(as(p3)).send({ text: 'let me in' }).expect(403);
    });

    let order, word, impostorId;
    test('starting a round deals a random turn order with everyone in it once', async () => {
        const res = await request(app).post(`/api/games/${code}/start`).set(as(host)).expect(200);
        order = res.body.turn.order.map((t) => t.userId);
        assert.equal(order.length, 3);
        assert.deepEqual([...order].sort(), [host.id, p1.id, p2.id].sort());
        assert.equal(res.body.turn.done, false);
        assert.equal(res.body.messages.at(-1).kind, 'system');
        // Nobody is up yet: everyone looks at their word first.
        assert.equal(res.body.turn.started, false);
        assert.equal(res.body.turn.currentUserId, null);
        assert.equal(res.body.turn.order.some((t) => t.isCurrent), false);

        const views = await Promise.all([host, p1, p2].map(get));
        word = views.find((v) => !v.you.isImpostor).you.word;
        impostorId = views.find((v) => v.you.isImpostor).you.userId;
        // Nothing secret ends up in the chat.
        views.forEach((v) => v.messages.forEach((m) => assert.ok(!m.text.includes(word))));
    });

    test('turns start once everyone has seen their word and tapped Ready', async () => {
        const first = byId(order[0]);
        await request(app).post(`/api/games/${code}/clue`).set(as(first)).send({ text: 'Early' }).expect(409);
        await request(app).post(`/api/games/${code}/skip`).set(as(host)).send({}).expect(409);
        await request(app).post(`/api/games/${code}/ready`).set(as(p3)).expect(403); // not in the game

        let res = await request(app).post(`/api/games/${code}/ready`).set(as(p1)).expect(200);
        await request(app).post(`/api/games/${code}/ready`).set(as(p1)).expect(200); // a second tap is fine
        res = await request(app).post(`/api/games/${code}/ready`).set(as(host)).expect(200);
        assert.equal(res.body.turn.started, false);
        assert.equal(res.body.turn.order.filter((t) => t.ready).length, 2);

        res = await request(app).post(`/api/games/${code}/ready`).set(as(p2)).expect(200);
        assert.equal(res.body.turn.started, true);
        assert.equal(res.body.turn.currentUserId, order[0]);
        assert.ok(res.body.turn.order[0].isCurrent);
        assert.match(res.body.messages.at(-1).text, /goes first/);
    });

    test('only the player whose turn it is can give a clue', async () => {
        const notUp = byId(order[1]);
        await request(app).post(`/api/games/${code}/clue`).set(as(notUp)).send({ text: 'fur' }).expect(409);
    });

    test('a player who knows the word cannot type it as their clue', async () => {
        const first = byId(order[0]);
        if (first.id === impostorId) return; // the impostor is never told what the word is
        const res = await request(app).post(`/api/games/${code}/clue`).set(as(first))
            .send({ text: `big ${word.toUpperCase()}` }).expect(400);
        assert.match(res.body.message, /secret word/);
    });

    test('the host cannot open the vote until every turn is done', async () => {
        await request(app).post(`/api/games/${code}/voting`).set(as(host)).expect(409);
    });

    test('a clue goes in the clue list (not the chat) and moves the turn on', async () => {
        const first = byId(order[0]);
        const res = await request(app).post(`/api/games/${code}/clue`).set(as(first))
            .send({ text: 'Wild' }).expect(200);
        assert.equal(res.body.turn.order[0].clue, 'Wild');
        assert.equal(res.body.turn.currentUserId, order[1]);
        // Everyone sees the clue in the clue list...
        const other = await get(byId(order[2]));
        assert.equal(other.turn.order[0].clue, 'Wild');
        // ...and the chat stays free for discussion.
        assert.ok(!res.body.messages.some((m) => m.kind === 'clue' || m.text.includes('Wild')));
        // seq numbers only go up
        const seqs = res.body.messages.map((m) => m.seq);
        assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b));
        // a second clue from the same player is refused
        await request(app).post(`/api/games/${code}/clue`).set(as(first)).send({ text: 'Again' }).expect(409);
    });

    test('host can skip a silent player, and a stale skip is refused', async () => {
        await request(app).post(`/api/games/${code}/skip`).set(as(p1)).send({ userId: order[1] }).expect(403);
        const res = await request(app).post(`/api/games/${code}/skip`).set(as(host))
            .send({ userId: order[1] }).expect(200);
        assert.equal(res.body.turn.order[1].skipped, true);
        assert.equal(res.body.turn.currentUserId, order[2]);
        // A second tap on the same "Skip" button doesn't skip the next player too.
        await request(app).post(`/api/games/${code}/skip`).set(as(host)).send({ userId: order[1] }).expect(409);
    });

    test('after the last clue the host can ask for another pass of clues', async () => {
        const last = byId(order[2]);
        const res = await request(app).post(`/api/games/${code}/clue`).set(as(last))
            .send({ text: 'Stripes' }).expect(200);
        assert.equal(res.body.turn.done, true);
        assert.equal(res.body.turn.currentUserId, null);
        await request(app).post(`/api/games/${code}/skip`).set(as(host)).send({}).expect(409);

        await request(app).post(`/api/games/${code}/clues/again`).set(as(p1)).expect(403);
        const again = await request(app).post(`/api/games/${code}/clues/again`).set(as(host)).expect(200);
        assert.equal(again.body.turn.pass, 2);
        assert.equal(again.body.turn.done, false);
        assert.equal(again.body.turn.currentUserId, order[0]); // same order as before
        assert.deepEqual(again.body.turn.order.map((t) => t.earlier), [['Wild'], [null], ['Stripes']]);
        assert.deepEqual(again.body.turn.order.map((t) => t.clue), [null, null, null]);
        // Not again until this pass is over, and no vote yet either.
        await request(app).post(`/api/games/${code}/clues/again`).set(as(host)).expect(409);
        await request(app).post(`/api/games/${code}/voting`).set(as(host)).expect(409);

        await request(app).post(`/api/games/${code}/clue`).set(as(byId(order[0]))).send({ text: 'Roar' }).expect(200);
        await request(app).post(`/api/games/${code}/clue`).set(as(byId(order[1]))).send({ text: 'Pounce' }).expect(200);
        await request(app).post(`/api/games/${code}/skip`).set(as(host)).send({ userId: order[2] }).expect(200);
    });

    test('then the host opens the vote, and every clue stays visible', async () => {
        const voting = await request(app).post(`/api/games/${code}/voting`).set(as(host)).expect(200);
        assert.equal(voting.body.status, 'voting');
        assert.deepEqual(voting.body.turn.order.map((t) => t.earlier), [['Wild'], [null], ['Stripes']]);
        assert.deepEqual(voting.body.turn.order.map((t) => t.clue), ['Roar', 'Pounce', null]);
        assert.equal(voting.body.turn.order.some((t) => t.isCurrent), false);
        await request(app).post(`/api/games/${code}/chat`).set(as(p2)).send({ text: 'sus' }).expect(200);
        await request(app).post(`/api/games/${code}/finish`).set(as(host)).expect(200);
    });

    test('someone leaving mid-round is taken out of the turn order', async () => {
        await request(app).post('/api/games/join').set(as(p3)).send({ code, nickname: 'Yui' }).expect(200);
        const start = await request(app).post(`/api/games/${code}/start`).set(as(host)).expect(200);
        const turns = start.body.turn.order.map((t) => t.userId);
        assert.equal(turns.length, 4);
        // The host doesn't wait for everyone to tap Ready this time.
        await request(app).post(`/api/games/${code}/clues/start`).set(as(p1)).expect(403);
        const started = await request(app).post(`/api/games/${code}/clues/start`).set(as(host)).expect(200);
        assert.equal(started.body.turn.currentUserId, turns[0]);

        // Whoever is up first gives a clue, then whoever is up next leaves.
        await request(app).post(`/api/games/${code}/clue`).set(as(byId(turns[0]))).send({ text: 'hmm' });
        const g = await get(host);
        const leaving = byId(g.turn.currentUserId);
        const viewer = users().find((u) => u !== leaving && u.id !== leaving.id);
        await request(app).post(`/api/games/${code}/leave`).set(as(leaving)).expect(200);

        const after = await get(viewer);
        if (after.status === 'reveal') {
            assert.equal(after.turn.order.length, 3);
            assert.ok(!after.turn.order.some((t) => t.userId === leaving.id));
            assert.equal(after.turn.currentUserId, turns[2]); // the next player is up
        } else {
            assert.equal(after.status, 'lobby'); // the impostor left, so the round ended
            assert.equal(after.turn, null);
        }
        assert.match(after.messages.at(-1).text, /left the game/);
    });

    test('switching back to in person hides the chat', async () => {
        // Use whoever is still in the game and is host now.
        const member = await Promise.all(users().map((u) =>
            request(app).get(`/api/games/${code}`).set(as(u)))).then((rs) => rs.find((r) => r.status === 200).body);
        const hostNow = byId(member.hostId);
        let state = await get(hostNow);
        if (state.status === 'reveal') {
            // Skip the remaining turns and end the round, so settings can change.
            while (!state.turn.done) {
                state = (await request(app).post(`/api/games/${code}/skip`).set(as(hostNow)).send({}).expect(200)).body;
            }
            await request(app).post(`/api/games/${code}/voting`).set(as(hostNow)).expect(200);
            await request(app).post(`/api/games/${code}/finish`).set(as(hostNow)).expect(200);
        }
        const res = await request(app).put(`/api/games/${code}/settings`).set(as(hostNow))
            .send({ mode: 'in-person' }).expect(200);
        assert.equal(res.body.settings.mode, 'in-person');
        assert.deepEqual(res.body.messages, []);
    });
});
