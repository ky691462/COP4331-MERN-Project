// ---------------------------------------------------------------------------
// Virtual mode pieces for the game page:
//  - TurnList: the round's random clue order, with each player's clue
//  - ClueBox:  "your turn" input, or who we're waiting for (+ Skip for the host)
//  - Chat:     everyone's clues and free chat, refreshed by the normal polling
// The server decides whose turn it is; these only show it and send actions.
// ---------------------------------------------------------------------------
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { GameState, TurnInfo } from '../lib/api';

const CLUE_MAX = 40;
const CHAT_MAX = 200;

export function TurnList({ turn, youId }: { turn: TurnInfo; youId: string }) {
  return (
    <ol className="turns" aria-label="Clue order">
      {turn.order.map((t) => (
        <li key={t.userId} className={t.isCurrent ? 'is-current' : t.skipped ? 'is-skipped' : ''}>
          <span className="turn-name">
            {t.nickname}{t.userId === youId && <span className="turn-you"> (you)</span>}
          </span>
          <span className="turn-clue">
            {t.clue ? `“${t.clue}”` : t.skipped ? 'Skipped' : t.isCurrent ? 'Typing…' : 'Waiting'}
          </span>
        </li>
      ))}
    </ol>
  );
}

// Returns true when the action went through, so the box can clear itself.
type Send = (text: string) => Promise<boolean>;

export function ClueBox({ game, busy, onClue, onSkip }: {
  game: GameState; busy: boolean; onClue: Send; onSkip: (userId: string) => void;
}) {
  const [text, setText] = useState('');
  const turn = game.turn;
  if (!turn) return null;

  if (turn.done) {
    return <p className="note clue-done">Everyone has had a turn. Talk it over in the chat{game.you.isHost ? ', then open the vote.' : ' while the host opens the vote.'}</p>;
  }

  const up = turn.order.find((t) => t.isCurrent);
  const mine = turn.currentUserId === game.you.userId;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (await onClue(text)) setText('');
  }

  return (
    <div className="clue-box">
      {mine ? (
        <form onSubmit={submit} className="clue-form">
          <label htmlFor="clue-input" className="clue-label">Your turn! Type a one-word clue</label>
          <div className="send-row">
            <input id="clue-input" value={text} maxLength={CLUE_MAX} autoComplete="off" autoFocus
              onChange={(e) => setText(e.target.value)} placeholder="Your clue" />
            <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>Send clue</button>
          </div>
        </form>
      ) : (
        <p className="clue-wait" role="status">Waiting for <strong>{up?.nickname}</strong> to type their clue…</p>
      )}
      {game.you.isHost && !mine && up && (
        <button type="button" className="btn btn-secondary btn-small" disabled={busy}
          onClick={() => onSkip(up.userId)}>
          Skip {up.nickname}
        </button>
      )}
    </div>
  );
}

export function Chat({ game, onSend }: { game: GameState; onSend: Send }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  // Stay pinned to the newest line, unless you scrolled up to read older ones.
  const stick = useRef(true);
  const lastSeq = game.messages.at(-1)?.seq ?? 0;

  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastSeq]);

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
    <section className="panel panel-join chat" aria-labelledby="chat-title">
      <h2 id="chat-title">Chat</h2>
      <ol className="chat-lines" ref={list} onScroll={onScroll} aria-live="polite">
        {game.messages.length === 0 && <li className="chat-system">No messages yet. Say hi!</li>}
        {game.messages.map((m) => {
          if (m.kind === 'system') return <li key={m.seq} className="chat-system">{m.text}</li>;
          const mine = m.userId === game.you.userId;
          return (
            <li key={m.seq} className={`chat-line ${mine ? 'is-mine' : ''} ${m.kind === 'clue' ? 'is-clue' : ''}`}>
              <span className="chat-who">{mine ? 'You' : m.nickname}{m.kind === 'clue' && ' · clue'}</span>
              <span className="chat-text">{m.text}</span>
            </li>
          );
        })}
      </ol>
      <form onSubmit={submit} className="send-row">
        <label htmlFor="chat-input" className="sr-only">Message</label>
        <input id="chat-input" value={text} maxLength={CHAT_MAX} autoComplete="off"
          onChange={(e) => setText(e.target.value)} placeholder="Message everyone" />
        <button type="submit" className="btn btn-secondary" disabled={sending || !text.trim()}>Send</button>
      </form>
    </section>
  );
}
