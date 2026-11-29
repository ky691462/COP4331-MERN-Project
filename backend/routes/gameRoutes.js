const express = require('express');
const router = express.Router();
const requireAuth = require('../middleware/auth');

const {
    listThemes, createGame, joinGame, getGame, setTheme, updateSettings,
    startRound, openVoting, markReady, startClues, anotherPass, giveClue, skipTurn, sendChat,
    castVote, finishVoting, leaveGame
} = require('../controllers/gameController');

// Word themes (no login needed so the home page can show them)
router.get('/themes', listThemes);

// Everything about games needs a logged-in user (Authorization: Bearer <token>)
router.post('/games', requireAuth, createGame);
router.post('/games/join', requireAuth, joinGame);
router.get('/games/:code', requireAuth, getGame);
router.put('/games/:code/theme', requireAuth, setTheme);
router.put('/games/:code/settings', requireAuth, updateSettings);
router.post('/games/:code/start', requireAuth, startRound);
router.post('/games/:code/voting', requireAuth, openVoting);
// Virtual mode: Ready after seeing your word (host can start turns anyway),
// type your clue on your turn, host skips a silent player, host asks for
// another pass of clues, free chat
router.post('/games/:code/ready', requireAuth, markReady);
router.post('/games/:code/clues/start', requireAuth, startClues);
router.post('/games/:code/clues/again', requireAuth, anotherPass);
router.post('/games/:code/clue', requireAuth, giveClue);
router.post('/games/:code/skip', requireAuth, skipTurn);
router.post('/games/:code/chat', requireAuth, sendChat);
router.post('/games/:code/vote', requireAuth, castVote);
router.post('/games/:code/finish', requireAuth, finishVoting);
router.post('/games/:code/leave', requireAuth, leaveGame);

module.exports = router;
