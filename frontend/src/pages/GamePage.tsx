import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar';
import CodeTiles from '../components/CodeTiles';
import JoinQR from '../components/JoinQR';
import ThemePicker, { ThemePickerPlaceholder } from '../components/ThemePicker';
import HolidayDecor from '../components/HolidayDecor';
import HintToggle from '../components/HintToggle';
import ConfirmDialog from '../components/ConfirmDialog';
import ModeToggle from '../components/ModeToggle';
import { ChatDrawer, ClueDialog, TurnBanner, TurnList } from '../components/VirtualRound';
import {
  ApiError, anotherPass, castVote, finishVoting, getThemes, leaveGame, markReady, openVoting, sendChat, sendClue,
  setGameSettings, setGameTheme, skipTurn, startClues, startRound,
  type GameMode, type GameState, type Theme,
} from '../lib/api';
import { useGame } from '../lib/useGame';
import { allClues } from '../lib/clues';
import { useHoliday } from '../lib/holiday';
import { useIdleLogout } from '../lib/useIdleLogout';

// One page for the whole game; what it shows follows game.status:
// lobby -> reveal (see your word, give clues) -> voting -> results -> next round.
// In virtual mode the reveal step asks each player for a typed clue in turn
// (a pop-up on your turn), and a Chat button opens free chat at any step.
const TOO_LATE = 'The game moved on before that went through, so your screen has been updated.';

function GamePage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { game, apply, gone, offline, refresh } = useGame(code.toUpperCase());
  // An action's error stays up only while the game is still on the screen it happened on.
  const [error, setError] = useState<{ msg: string; at: GameState['status'] } | null>(null);
  const [busy, setBusy] = useState(false);
  // null = still loading (a same-size placeholder shows), [] = failed to load (no picker)
  const [themes, setThemes] = useState<Theme[] | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  useIdleLogout();
  useHoliday(game?.theme.id);

  useEffect(() => {
    getThemes().then((res) => setThemes(res.themes)).catch(() => setThemes([])); // [] = picker just won't show
  }, []);

  // Run a game action; its reply replaces the state right away.
  // If the game already moved on (e.g. a vote tapped just as voting closed),
  // show the latest screen with a plain note instead of the server's error.
  // Returns true when it went through (the chat box uses that to clear itself).
  async function act(action: () => Promise<GameState>): Promise<boolean> {
    if (!game) return false;
    const was = game.status;
    setBusy(true);
    setError(null);
    try {
      apply(await action());
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      if (err instanceof ApiError && err.status === 409) {
        const latest = await refresh();
        const now = latest?.status ?? was;
        setError({ msg: now !== was ? TOO_LATE : msg, at: now });
      } else {
        setError({ msg, at: was });
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function doLeave() {
    try { await leaveGame(code); } catch { /* leaving anyway */ }
    navigate('/home');
  }

  // Leave game asks first, so a stray tap doesn't drop you out of the room.
  const leaveButton = (
    <button type="button" className="btn btn-ghost" onClick={() => setConfirmLeave(true)}>Leave game</button>
  );

  if (gone) {
    return (
      <div className="app">
        <TopBar />
        <main className="home">
          <h1>This game is over</h1>
          <p className="lede">{gone}</p>
          <Link to="/home" className="btn btn-secondary btn-inline">Back to home</Link>
        </main>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="app">
        <TopBar />
        <main className="home"><p className="lede" role="status">Loading the game…</p></main>
      </div>
    );
  }

  const host = game.players.find((p) => p.isHost);
  const hostName = game.you.isHost ? 'you' : host?.nickname ?? 'the host';

  return (
    <div className="app">
      <HolidayDecor themeId={game.theme.id} />
      <TopBar actions={leaveButton} />
      <ConfirmDialog open={confirmLeave} title="Leave this game?"
        body={game.you.isHost
          ? 'You’ll be taken out of the room, and hosting passes to the next player.'
          : 'You’ll be taken out of the room. You can join again with the code between rounds.'}
        confirmLabel="Leave game" cancelLabel="Stay"
        onConfirm={doLeave} onCancel={() => setConfirmLeave(false)} />

      <main className="home game">
        <div className="game-meta">
          <span className="chip chip-theme"><span aria-hidden="true">{game.theme.emoji}</span> {game.theme.name}</span>
          <span className="chip">Room <strong>{game.code}</strong></span>
          {game.round > 0 && <span className="chip">Round {game.round}</span>}
        </div>

        {offline && <div className="alert alert-info" role="status">Reconnecting to the server…</div>}
        {error && error.at === game.status && <div className="alert alert-error" role="alert">{error.msg}</div>}

        {game.status === 'lobby' && (
          <Lobby game={game} themes={themes} busy={busy} hostName={hostName}
            onTheme={(t) => act(() => setGameTheme(game.code, t))}
            onHints={(on) => act(() => setGameSettings(game.code, { hints: on }))}
            onMode={(m) => act(() => setGameSettings(game.code, { mode: m }))}
            onStart={() => act(() => startRound(game.code))} />
        )}
        {game.status === 'reveal' && (
          <Reveal game={game} busy={busy} hostName={hostName}
            error={error && error.at === 'reveal' ? error.msg : null}
            onVote={() => act(() => openVoting(game.code))}
            onClue={(text) => act(() => sendClue(game.code, text))}
            onSkip={(id) => act(() => skipTurn(game.code, id))}
            onReady={() => act(() => markReady(game.code))}
            onStartClues={() => act(() => startClues(game.code))}
            onAgain={() => act(() => anotherPass(game.code))} />
        )}
        {game.status === 'voting' && (
          <Voting game={game} busy={busy}
            onVote={(id) => act(() => castVote(game.code, id))}
            onFinish={() => act(() => finishVoting(game.code))} />
        )}
        {game.status === 'results' && (
          <Results game={game} themes={themes} busy={busy} hostName={hostName}
            onTheme={(t) => act(() => setGameTheme(game.code, t))}
            onHints={(on) => act(() => setGameSettings(game.code, { hints: on }))}
            onMode={(m) => act(() => setGameSettings(game.code, { mode: m }))}
            onNext={() => act(() => startRound(game.code))} />
        )}

      </main>

      {game.settings.mode === 'virtual' && (
        <ChatDrawer game={game} onSend={(text) => act(() => sendChat(game.code, text))} />
      )}
    </div>
  );
}

// ---------- Lobby ----------
function Lobby({ game, themes, busy, hostName, onTheme, onHints, onMode, onStart }: {
  game: GameState; themes: Theme[] | null; busy: boolean; hostName: string;
  onTheme: (id: string) => void; onHints: (on: boolean) => void; onMode: (m: GameMode) => void; onStart: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const missing = Math.max(0, game.minPlayers - game.players.length);

  async function copyCode() {
    try { await navigator.clipboard.writeText(game.code); setCopied(true); } catch { setCopied(false); }
  }

  return (
    <>
      <h1>{game.you.isHost ? 'Your room is open' : 'You’re in!'}</h1>
      <p className="lede">
        {game.you.isHost
          ? 'Share the code. Start when everyone’s here.'
          : `Waiting for ${hostName} to start the game.`}
      </p>

      <div className="grid">
        <section className="panel panel-host" aria-labelledby="code-title">
          <h2 id="code-title">Room code</h2>
          <div className="room" aria-live="polite">
            <CodeTiles code={game.code} />
            <button type="button" className="btn btn-secondary" onClick={copyCode}>
              {copied ? 'Copied' : 'Copy code'}
            </button>
            <JoinQR code={game.code} />
          </div>
        </section>

        <section className="panel panel-join" aria-labelledby="players-title">
          <h2 id="players-title">Players <span className="count">{game.players.length}/{game.maxPlayers}</span></h2>
          <PlayerList game={game} />
          {game.you.isHost ? (
            <>
              {themes === null ? <ThemePickerPlaceholder /> : themes.length > 0 && (
                <ThemePicker themes={themes} value={game.theme.id} onChange={onTheme} disabled={busy} name="lobby-theme" />
              )}
              <ModeToggle mode={game.settings.mode} onChange={onMode} disabled={busy} />
              <HintToggle on={game.settings.hints} onChange={onHints} disabled={busy} />
              <ActionBar>
                <button type="button" className="btn btn-primary" onClick={onStart} disabled={busy || !game.canStart}>
                  {busy ? 'Dealing…' : 'Start game'}
                </button>
              </ActionBar>
              {missing > 0 && (
                <p className="note">Need {missing} more {missing === 1 ? 'player' : 'players'} to start (minimum {game.minPlayers}).</p>
              )}
            </>
          ) : (
            <>
              <p className="note">The host picks the theme and starts the round.</p>
              <HintsNote game={game} />
            </>
          )}
        </section>
      </div>
    </>
  );
}

// ---------- Reveal: see your word, give clues ----------
// In person: clues are said out loud. Virtual: players type them in turn.
function Reveal({ game, busy, hostName, error, onVote, onClue, onSkip, onReady, onStartClues, onAgain }: {
  game: GameState; busy: boolean; hostName: string; error: string | null; onVote: () => void;
  onClue: (text: string) => Promise<boolean>; onSkip: (userId: string) => void;
  onReady: () => void; onStartClues: () => void; onAgain: () => void;
}) {
  // Hidden by default so people next to you can't peek.
  const [shown, setShown] = useState(false);
  // Virtual: you can tap Ready only after you've looked at your card once.
  const [seen, setSeen] = useState(false);
  const { isImpostor, word } = game.you;
  const virtual = game.settings.mode === 'virtual' && game.turn !== null;
  // Virtual: the vote opens only once everyone has given a clue (or was skipped).
  const cluesDone = !virtual || game.turn!.done;
  const myTurn = virtual && game.turn!.currentUserId === game.you.userId;
  const up = virtual ? game.turn!.order.find((t) => t.isCurrent) : undefined;
  // The clue pop-up opens by itself on your turn. "Not yet" hides it for this round.
  const [hiddenFor, setHiddenFor] = useState<number | null>(null);
  const clueOpen = myTurn && hiddenFor !== game.round;

  return (
    <>
      <h1>Your secret</h1>
      <p className="lede">
        {virtual
          ? 'Tap the card to see it. Players take turns in a random order, and a pop-up asks for your clue when it’s yours.'
          : 'Tap the card to see it. Then take turns giving a one-word clue out loud.'}
      </p>

      {virtual && (
        <>
          <TurnBanner game={game} seen={seen} busy={busy} onReady={onReady} onStartClues={onStartClues}
            onOpenClue={() => setHiddenFor(null)} />
          <ClueDialog game={game} open={clueOpen} busy={busy} error={clueOpen ? error : null}
            onClose={() => setHiddenFor(game.round)} onClue={onClue} />
        </>
      )}

      <div className="reveal">
        <button type="button" className={`word-card ${shown ? 'is-shown' : ''} ${shown && isImpostor ? 'is-impostor' : ''}`}
          onClick={() => { setShown(!shown); setSeen(true); }} aria-pressed={shown}
          aria-label={shown ? 'Hide your word' : 'Show your word'}>
          {!shown && <span className="word-back">Tap to reveal</span>}
          {shown && !isImpostor && (
            <>
              <span className="word-label">Your word</span>
              <span className="word">{word}</span>
              <span className="word-hint">Don’t say it! Hint at it.</span>
            </>
          )}
          {shown && isImpostor && (
            <>
              <span className="word-label">You are</span>
              <span className="word">the impostor</span>
              <span className="word-hint">Theme: {game.theme.emoji} {game.theme.name}. Blend in.</span>
              {game.settings.hints && (
                <span className="word-clue">
                  <small>Your hint</small>
                  {game.you.hint ?? 'No hint for this word. Bluff!'}
                </span>
              )}
            </>
          )}
        </button>

        <section className="panel panel-join reveal-side" aria-labelledby="round-title">
          <h2 id="round-title">
            {virtual ? `Round ${game.round} clues` : `Round ${game.round}`}
            {virtual && game.turn!.pass > 1 && <span className="count">clue round {game.turn!.pass}</span>}
          </h2>
          {virtual ? (
            <>
              <TurnList turn={game.turn!} youId={game.you.userId} />
              {/* The host can move past a player who isn't answering. */}
              {game.you.isHost && up && !myTurn && (
                <button type="button" className="btn btn-secondary btn-small skip-btn" disabled={busy}
                  onClick={() => onSkip(up.userId)}>
                  Skip {up.nickname}
                </button>
              )}
              {/* After every turn the host can ask for one more pass of clues. */}
              {game.you.isHost && cluesDone && (
                <button type="button" className="btn btn-secondary btn-small skip-btn" disabled={busy} onClick={onAgain}>
                  Another round of clues
                </button>
              )}
            </>
          ) : (
            <PlayerList game={game} />
          )}
          {game.you.isHost ? (
            <ActionBar>
              <button type="button" className="btn btn-primary" onClick={onVote} disabled={busy || !cluesDone}>
                {!cluesDone ? 'Waiting for clues…' : virtual ? 'Ready to vote' : 'Everyone’s given a clue: vote'}
              </button>
            </ActionBar>
          ) : (
            <p className="note">When everyone has given a clue, {hostName} opens the vote.</p>
          )}
        </section>
      </div>
    </>
  );
}

// ---------- Voting ----------
function Voting({ game, busy, onVote, onFinish }: {
  game: GameState; busy: boolean; onVote: (id: string) => void; onFinish: () => void;
}) {
  const voted = game.players.filter((p) => p.hasVoted).length;
  const others = game.players.filter((p) => p.userId !== game.you.userId);

  return (
    <>
      <h1>Who’s the impostor?</h1>
      <p className="lede">
        {game.you.vote ? 'Vote counted. You can change it until everyone has voted.' : 'Pick the player you think didn’t know the word.'}
      </p>

      <ul className="vote-grid" aria-label="Players to vote for">
        {others.map((p) => {
          const mine = game.you.vote === p.userId;
          // Virtual mode: show what each player typed, to help you decide.
          const t = game.turn?.order.find((x) => x.userId === p.userId);
          return (
            <li key={p.userId}>
              <button type="button" className={`vote-card ${mine ? 'is-mine' : ''}`} disabled={busy}
                aria-pressed={mine} onClick={() => onVote(p.userId)}>
                <span className="vote-name">{p.nickname}</span>
                {t && <span className="vote-clue">{allClues(t).join(' · ') || 'No clue'}</span>}
                <span className="vote-state">{mine ? 'Your vote' : 'Vote'}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="vote-progress" role="status">
        <strong>{voted} of {game.players.length}</strong> have voted
        <ul className="dots" aria-hidden="true">
          {game.players.map((p) => <li key={p.userId} className={p.hasVoted ? 'on' : ''} title={p.nickname} />)}
        </ul>
      </div>
      {game.you.isHost && voted < game.players.length && (
        <ActionBar>
          <button type="button" className="btn btn-secondary btn-inline" onClick={onFinish} disabled={busy}>
            End the vote now
          </button>
        </ActionBar>
      )}
    </>
  );
}

// ---------- Results ----------
function Results({ game, themes, busy, hostName, onTheme, onHints, onMode, onNext }: {
  game: GameState; themes: Theme[] | null; busy: boolean; hostName: string;
  onTheme: (id: string) => void; onHints: (on: boolean) => void; onMode: (m: GameMode) => void; onNext: () => void;
}) {
  const r = game.result!;
  const youWereIt = r.impostorId === game.you.userId;
  const nameOf = (id: string | null) => game.players.find((p) => p.userId === id)?.nickname ?? '—';
  const most = Math.max(1, ...r.votes.map((v) => v.votes));
  const ranking = [...game.players].sort((a, b) => b.score - a.score);

  return (
    <>
      <h1>{r.caught ? 'Impostor caught!' : 'The impostor got away!'}</h1>
      <p className="lede">
        {youWereIt ? 'You were' : <><strong>{r.impostorNickname}</strong> was</>} the impostor. The word was <strong>{r.word}</strong>.
        {r.hint && <> The impostor’s hint was <strong>“{r.hint}”</strong>.</>}
      </p>

      <div className="grid">
        <section className="panel panel-host" aria-labelledby="votes-title">
          <h2 id="votes-title">Votes</h2>
          <ul className="tally">
            {r.votes.map((v) => (
              <li key={v.userId} className={v.userId === r.impostorId ? 'is-impostor' : ''}>
                <span className="tally-name">
                  {v.nickname}{v.userId === r.impostorId && <span className="tag">Impostor</span>}
                </span>
                <span className="tally-bar"><span style={{ width: `${(v.votes / most) * 100}%` }} /></span>
                <span className="tally-num">{v.votes}</span>
                <span className="tally-for">voted for {nameOf(v.votedFor)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel panel-join" aria-labelledby="score-title">
          <h2 id="score-title">Scores</h2>
          <ol className="scores">
            {ranking.map((p) => (
              <li key={p.userId}><span>{p.nickname}{p.userId === game.you.userId && ' (you)'}</span><strong>{p.score}</strong></li>
            ))}
          </ol>
          <p className="note">Catch the impostor: +1 for each correct vote. Impostor escapes: +2.</p>
          {game.you.isHost ? (
            <>
              {themes === null ? <ThemePickerPlaceholder /> : themes.length > 0 && (
                <ThemePicker themes={themes} value={game.theme.id} onChange={onTheme} disabled={busy} name="next-theme" />
              )}
              <ModeToggle mode={game.settings.mode} onChange={onMode} disabled={busy} />
              <HintToggle on={game.settings.hints} onChange={onHints} disabled={busy} />
              <ActionBar>
                <button type="button" className="btn btn-primary" onClick={onNext} disabled={busy || !game.canStart}>
                  {busy ? 'Dealing…' : 'Play another round'}
                </button>
              </ActionBar>
              {!game.canStart && <p className="note">Need at least {game.minPlayers} players for another round.</p>}
            </>
          ) : (
            <>
              <p className="note">Waiting for {hostName} to start the next round. New players can join now.</p>
              <HintsNote game={game} />
            </>
          )}
        </section>
      </div>
    </>
  );
}

// Holds the host's main button for each step. On a computer it sits where it
// always did; on a phone, CSS pins it to the bottom of the screen so it's
// always under your thumb, even when the page is scrolled.
function ActionBar({ children }: { children: ReactNode }) {
  return <div className="action-bar">{children}</div>;
}

// Lets players (not just the host) see the host's settings.
function HintsNote({ game }: { game: GameState }) {
  return (
    <p className="note">
      Impostor hint: <strong>{game.settings.hints ? 'on' : 'off'}</strong>
      {' · '}Clues: <strong>{game.settings.mode === 'virtual' ? 'typed (virtual)' : 'out loud (in person)'}</strong>
    </p>
  );
}

function PlayerList({ game }: { game: GameState }) {
  return (
    <ul className="players" aria-label="Players in room">
      {game.players.map((p) => (
        <li key={p.userId}>
          {p.nickname}
          {p.isHost && <span className="tag">Host</span>}
          {p.userId === game.you.userId && <span className="sr-only"> (you)</span>}
        </li>
      ))}
    </ul>
  );
}

export default GamePage;
