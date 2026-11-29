// ---------------------------------------------------------------------------
// Virtual mode pieces for the game page:
//  - TurnBanner: the Ready check, then whose turn it is ("Ana is entering
//                their clue…"), then "All clues are in"
//  - TurnList:   this round's clue list, in the random turn order (with the
//                clues from earlier passes when the host asked for more)
//  - ClueDialog: the pop-up that asks for your clue when it's your turn
//  - ChatDrawer: free chat in a side panel you open with the Chat button
// The server decides whose turn it is; these only show it and send actions.
// Everything updates through the game page's normal polling.
// ---------------------------------------------------------------------------
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { GameState, TurnInfo } from '../lib/api';

const CLUE_MAX = 40;
const CHAT_MAX = 200;

// Returns true when the action went through, so a box can clear itself.
type Send = (text: string) => Promise<boolean>;

// ---------- Whose turn it is ----------
// Three stages: everyone looks at their word and taps Ready -> turns, one
// player at a time -> all clues in (the host picks: vote or another pass).
export function TurnBanner({ game, seen, busy, onReady, onStartClues, onOpenClue }: {
  game: GameState; seen: boolean; busy: boolean;
  onReady: () => void; onStartClues: () => void; onOpenClue: () => void;
}) {
  const turn = game.turn;
  if (!turn) return null;
  const up = turn.order.find((t) => t.isCurrent);
  const mine = turn.currentUserId === game.you.userId;

  let body;
  if (!turn.started) {
    const readyCount = turn.order.filter((t) => t.ready).length;
    const meReady = turn.order.find((t) => t.userId === game.you.userId)?.ready;
    body = (
      <>
        <span>
          {meReady
            ? <><strong>You’re ready.</strong> Waiting for the others to see their words</>
            : <><strong>Look at your word</strong>, then tap Ready. Turns start when everyone is ready</>}
          {' '}({readyCount} of {turn.order.length})
        </span>
        {!meReady && (
          <button type="button" className="btn btn-primary btn-small" onClick={onReady} disabled={busy || !seen}
            title={seen ? undefined : 'Tap your card first'}>
            {seen ? 'Ready' : 'Tap your card first'}
          </button>
        )}
        {game.you.isHost && (
          <button type="button" className="btn btn-secondary btn-small" onClick={onStartClues} disabled={busy}>
            Start clues now
          </button>
        )}
      </>
    );
  } else if (turn.done) {
    body = <><strong>All clues are in.</strong> {game.you.isHost
      ? 'Open the vote, or ask for another round of clues.'
      : 'The host picks next: vote, or another round of clues.'}</>;
  } else if (mine) {
    body = (
      <>
        <strong>It’s your turn!</strong>
        <button type="button" className="btn btn-primary btn-small" onClick={onOpenClue}>Enter your clue</button>
      </>
    );
  } else {
    body = <><strong>{up?.nickname}</strong> is entering their clue<span className="typing-dots" aria-hidden="true"><i /><i /><i /></span></>;
  }

  return <div className={`turn-banner ${mine ? 'is-mine' : ''}`} role="status">{body}</div>;
}

// ---------- The clue list ----------
export function TurnList({ turn, youId }: { turn: TurnInfo; youId: string }) {
  return (
    <ol className="turns" aria-label="Clues in turn order">
      {turn.order.map((t) => {
        const earlier = t.earlier.map((c) => (c ? `“${c}”` : '—')).join(' · ');
        let now;
        if (!turn.started) now = t.ready ? 'Ready ✓' : 'Looking…';
        else if (t.clue) now = `“${t.clue}”`;
        else if (t.skipped) now = 'Skipped';
        else if (t.isCurrent) now = 'Entering…';
        else now = turn.done ? '—' : 'Waiting';
        return (
          <li key={t.userId} className={t.isCurrent ? 'is-current' : t.skipped ? 'is-skipped' : t.clue ? 'has-clue' : ''}>
            <span className="turn-name">
              {t.nickname}{t.userId === youId && <span className="turn-you"> (you)</span>}
            </span>
            <span className="turn-clue">
              {earlier && <span className="turn-earlier">{earlier} · </span>}
              {now}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- Your-turn pop-up ----------
// Opens by itself when your turn comes. "Not yet" hides it; the banner's
// "Enter your clue" button brings it back. Uses the browser's <dialog> like
// the leave-game confirm, so it dims the page and keeps keyboard focus inside.
export function ClueDialog({ game, open, busy, error, onClose, onClue }: {
  game: GameState; open: boolean; busy: boolean; error: string | null;
  onClose: () => void; onClue: Send;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const { isImpostor, word, hint } = game.you;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    if (await onClue(text)) setText('');
  }

  return (
    <dialog ref={ref} className="confirm clue-dialog" aria-labelledby="clue-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form className="confirm-card" onSubmit={submit}>
        <h2 id="clue-title">Your turn!</h2>
        {/* A reminder of what you're hinting at, so you don't have to flip the card. */}
        <p className={`clue-reminder ${isImpostor ? 'is-impostor' : ''}`}>
          {isImpostor
            ? <>You’re the impostor. Theme: <strong>{game.theme.emoji} {game.theme.name}</strong>
                {game.settings.hints && hint && <>. Hint: <strong>{hint}</strong></>}. Blend in.</>
            : <>Your word is <strong>{word}</strong>. Hint at it without saying it.</>}
        </p>
        <label htmlFor="clue-input" className="clue-label">Enter your clue</label>
        <input id="clue-input" className="clue-input" value={text} maxLength={CLUE_MAX} autoComplete="off"
          autoFocus onChange={(e) => setText(e.target.value)} placeholder="One word" />
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="confirm-buttons">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Not yet</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>Reveal clue</button>
        </div>
      </form>
    </dialog>
  );
}

// ---------- Free chat, in a side panel ----------
// A Chat button sits in the corner with a count of messages you haven't seen.
// It opens a panel on the right (a sheet from the bottom on phones).
export function ChatDrawer({ game, onSend }: { game: GameState; onSend: Send }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const lastSeq = game.messages.at(-1)?.seq ?? 0;
  // The newest line you've seen: set when you arrive and when you close the
  // panel (while it's open, nothing counts as unread).
  const [seenSeq, setSeenSeq] = useState(lastSeq);
  const list = useRef<HTMLOListElement>(null);
  // Stay pinned to the newest line, unless you scrolled up to read older ones.
  const stick = useRef(true);

  const unread = open ? 0 : game.messages.filter(
    (m) => m.seq > seenSeq && m.kind === 'chat' && m.userId !== game.you.userId,
  ).length;

  useEffect(() => {
    const el = list.current;
    if (el && open && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastSeq, open]);

  function onScroll() {
    const el = list.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    const ok = await onSend(text);
    setSending(false);
    if (ok) setText('');
  }

  return (
    <>
      {!open && (
        <button type="button" className="chat-fab" onClick={() => { stick.current = true; setOpen(true); }}
          aria-label={unread ? `Open chat, ${unread} new` : 'Open chat'}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
          </svg>
          Chat
          {unread > 0 && <span className="chat-badge">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}

      {open && (
        <aside className="chat-drawer" aria-labelledby="chat-title">
          <div className="chat-head">
            <h2 id="chat-title">Chat</h2>
            <button type="button" className="btn btn-secondary btn-small" onClick={() => { setSeenSeq(lastSeq); setOpen(false); }}>Close</button>
          </div>
          <ol className="chat-lines" ref={list} onScroll={onScroll} aria-live="polite">
            {game.messages.length === 0 && <li className="chat-system">No messages yet. Say hi!</li>}
            {game.messages.map((m) => {
              if (m.kind === 'system') return <li key={m.seq} className="chat-system">{m.text}</li>;
              const mine = m.userId === game.you.userId;
              return (
                <li key={m.seq} className={`chat-line ${mine ? 'is-mine' : ''}`}>
                  <span className="chat-who">{mine ? 'You' : m.nickname}</span>
                  <span className="chat-text">{m.text}</span>
                </li>
              );
            })}
          </ol>
          <form onSubmit={submit} className="send-row">
            <label htmlFor="chat-input" className="sr-only">Message</label>
            <input id="chat-input" value={text} maxLength={CHAT_MAX} autoComplete="off" autoFocus
              onChange={(e) => setText(e.target.value)} placeholder="Message everyone" />
            <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>Send</button>
          </form>
        </aside>
      )}
    </>
  );
}
