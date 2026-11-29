const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    nickname: { type: String, required: true, trim: true, maxlength: 20 },
    score: { type: Number, default: 0 },
    // Virtual mode: has this player looked at their word and tapped Ready?
    ready: { type: Boolean, default: false },
    // Who this player voted for in the current round (null = not voted yet)
    vote: { type: mongoose.Schema.Types.ObjectId, default: null },
    joinedAt: { type: Date, default: Date.now }
}, { _id: false });

// One line in the game's chat (virtual mode). "chat" = free discussion,
// "system" = a note from the game (round started, someone left...). Clues are
// kept in `turns`, not the chat ("clue" stays allowed for games saved before).
// `seq` counts up so the screens can tell new lines apart.
const messageSchema = new mongoose.Schema({
    seq: { type: Number, required: true },
    kind: { type: String, enum: ['clue', 'chat', 'system'], required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, default: null },
    nickname: { type: String, default: null },
    text: { type: String, required: true, maxlength: 200 },
    round: { type: Number, default: 0 },
    at: { type: Date, default: Date.now }
}, { _id: false });

// Virtual mode: one player's turn to give a clue this round.
const turnSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    clue: { type: String, default: null },   // what they typed in the current pass
    skipped: { type: Boolean, default: false }, // the host skipped them in the current pass
    // Clues from earlier passes this round, oldest first (null = skipped that pass)
    earlier: { type: [String], default: [] }
}, { _id: false });

const resultSchema = new mongoose.Schema({
    impostorId: mongoose.Schema.Types.ObjectId,
    word: String,
    // The hint the impostor got that round (null when hints were off)
    hint: { type: String, default: null },
    caught: Boolean,
    // userId (as string) -> number of votes received
    tally: { type: Map, of: Number }
}, { _id: false });

const gameSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true, uppercase: true },
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    theme: { type: String, required: true },
    // lobby -> reveal (everyone sees their word and gives a clue: out loud,
    //                 or typed on their turn in virtual mode)
    //       -> voting -> results -> (next round) reveal ...
    status: {
        type: String,
        enum: ['lobby', 'reveal', 'voting', 'results'],
        default: 'lobby'
    },
    round: { type: Number, default: 0 },
    word: { type: String, default: null },
    // The vague hint for this round's word (only the impostor sees it).
    hint: { type: String, default: null },
    // Host setting: give the impostor a hint each round. Changed between rounds.
    hintsEnabled: { type: Boolean, default: true },
    // Host setting: "in-person" (clues out loud) or "virtual" (players type
    // their clue on their turn and it shows up in the chat). Changed between rounds.
    mode: { type: String, enum: ['in-person', 'virtual'], default: 'in-person' },
    // Virtual mode: this round's turns in a random order, and whose turn it is
    // (an index into turns; equal to turns.length once everyone is done).
    turns: { type: [turnSchema], default: [] },
    turnIndex: { type: Number, default: 0 },
    // Virtual mode: turns begin only once everyone has seen their word and
    // tapped Ready (or the host starts them). Then the host can ask for
    // another pass of clues (cluePass counts them) before opening the vote.
    cluesStarted: { type: Boolean, default: false },
    cluePass: { type: Number, default: 1 },
    // Virtual mode chat, oldest first. Only the latest MAX_MESSAGES are kept.
    messages: { type: [messageSchema], default: [] },
    messageSeq: { type: Number, default: 0 },
    impostorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    usedWords: { type: [String], default: [] },
    players: { type: [playerSchema], default: [] },
    lastResult: { type: resultSchema, default: null }
}, {
    timestamps: true,
    // Two requests that change the same game at the same moment can't
    // overwrite each other: the second save fails and is retried.
    optimisticConcurrency: true
});

// Abandoned games are cleaned up 6 hours after their last change.
gameSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 6 * 60 * 60 });

module.exports = mongoose.model('Game', gameSchema);
