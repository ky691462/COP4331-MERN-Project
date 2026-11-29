// ---------------------------------------------------------------------------
// Virtual mode pieces for the game screen (same as the website's
// components/ModeToggle.tsx and components/VirtualRound.tsx):
//  - ModeToggle: host picks In person or Virtual
//  - TurnList:   the round's random clue order, with each player's clue
//  - ClueBox:    "your turn" text box, or who we're waiting for (+ Skip for the host)
//  - Chat:       everyone's clues and free chat, refreshed by the normal polling
// ---------------------------------------------------------------------------
import { useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Btn, H2, Lifted, Panel, T } from '@/components/ui';
import { useApp } from '@/lib/app-context';
import { fonts } from '@/lib/colors';
import type { GameMode, GameState, TurnInfo } from '@/lib/api';

const CLUE_MAX = 40;
const CHAT_MAX = 200;

// Returns true when the action went through, so the box can clear itself.
type Send = (text: string) => Promise<boolean>;

const OPTIONS: { value: GameMode; title: string; sub: string }[] = [
  { value: 'in-person', title: 'In person', sub: 'Say clues out loud' },
  { value: 'virtual', title: 'Virtual', sub: 'Type clues, chat' },
];

export function ModeToggle({ mode, onChange, disabled = false }: {
  mode: GameMode; onChange: (mode: GameMode) => void; disabled?: boolean;
}) {
  const { colors } = useApp();
  return (
    <View style={{ marginTop: 18, marginBottom: 14 }} accessibilityRole="radiogroup" accessibilityLabel="How do you play?">
      <T weight="bold" size={15} style={{ marginBottom: 6 }}>How do you play?</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {OPTIONS.map((o) => {
          const on = mode === o.value;
          return (
            <Pressable key={o.value} onPress={() => !on && onChange(o.value)} disabled={disabled} style={{ flex: 1, opacity: disabled ? 0.75 : 1 }}
              accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} accessibilityLabel={`${o.title}: ${o.sub}`}>
              <Lifted radius={12} lift={on ? 4 : 0} bg={on ? colors.ink : colors.haze} innerStyle={{ paddingHorizontal: 12, paddingVertical: 9 }}>
                <T weight="heavy" color={on ? colors.paper : colors.ink}>{o.title}</T>
                <T size={13} color={on ? colors.paper : colors.muted}>{o.sub}</T>
              </Lifted>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function TurnList({ turn, youId }: { turn: TurnInfo; youId: string }) {
  const { colors } = useApp();
  return (
    <View style={{ gap: 6, marginBottom: 14 }} accessibilityLabel="Clue order">
      {turn.order.map((t, i) => {
        const status = t.clue ? `“${t.clue}”` : t.skipped ? 'Skipped' : t.isCurrent ? 'Typing…' : 'Waiting';
        return (
          <Lifted key={t.userId} radius={10} lift={t.isCurrent ? 4 : 0} bg={t.isCurrent ? colors.haze : colors.paper}
            style={{ opacity: t.skipped ? 0.6 : 1 }}
            innerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.line,
              alignItems: 'center', justifyContent: 'center', backgroundColor: t.isCurrent ? colors.ink : colors.haze }}>
              <T weight="heavy" size={13} color={t.isCurrent ? colors.paper : colors.ink}>{i + 1}</T>
            </View>
            <T weight="bold" style={{ flex: 1 }}>
              {t.nickname}{t.userId === youId ? <T color={colors.muted}> (you)</T> : null}
            </T>
            <T weight="heavy" style={{ flexShrink: 1, textAlign: 'right' }}>{status}</T>
          </Lifted>
        );
      })}
    </View>
  );
}

// A text box with a send button next to it (used for clues and chat).
function SendRow({ value, onChange, onSend, placeholder, label, max, buttonLabel, busy, kind = 'primary' }: {
  value: string; onChange: (s: string) => void; onSend: () => void; placeholder: string; label: string;
  max: number; buttonLabel: string; busy: boolean; kind?: 'primary' | 'secondary';
}) {
  const { colors } = useApp();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
      <TextInput value={value} onChangeText={onChange} maxLength={max} placeholder={placeholder}
        placeholderTextColor={colors.muted} accessibilityLabel={label} returnKeyType="send"
        onSubmitEditing={onSend} blurOnSubmit={false} autoCorrect={false}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{ flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 16, borderWidth: 2, borderRadius: 10,
          paddingHorizontal: 12, paddingVertical: 10, color: colors.ink,
          borderColor: focus ? colors.odd : colors.line, backgroundColor: focus ? colors.paper : colors.haze }} />
      <Btn kind={kind} label={buttonLabel} onPress={onSend} disabled={busy || !value.trim()} />
    </View>
  );
}

export function ClueBox({ game, busy, onClue, onSkip }: {
  game: GameState; busy: boolean; onClue: Send; onSkip: (userId: string) => void;
}) {
  const { colors } = useApp();
  const [text, setText] = useState('');
  const turn = game.turn;
  if (!turn) return null;

  if (turn.done) {
    return (
      <T size={15} color={colors.muted}>
        Everyone has had a turn. Talk it over in the chat{game.you.isHost ? ', then open the vote.' : ' while the host opens the vote.'}
      </T>
    );
  }

  const up = turn.order.find((t) => t.isCurrent);
  const mine = turn.currentUserId === game.you.userId;

  async function send() {
    if (!text.trim()) return;
    if (await onClue(text)) setText('');
  }

  return (
    <View style={{ gap: 10 }}>
      {mine ? (
        <>
          <T weight="heavy">Your turn! Type a one-word clue</T>
          <SendRow value={text} onChange={setText} onSend={send} placeholder="Your clue" label="Your clue"
            max={CLUE_MAX} buttonLabel="Send clue" busy={busy} />
        </>
      ) : (
        <T size={15} color={colors.muted} accessibilityLiveRegion="polite">
          Waiting for <T weight="heavy" size={15}>{up?.nickname}</T> to type their clue…
        </T>
      )}
      {game.you.isHost && !mine && up && (
        <View style={{ alignSelf: 'flex-start' }}>
          <Btn kind="secondary" label={`Skip ${up.nickname}`} disabled={busy} onPress={() => onSkip(up.userId)} />
        </View>
      )}
    </View>
  );
}

export function Chat({ game, onSend }: { game: GameState; onSend: Send }) {
  const { colors } = useApp();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<ScrollViewInstance>(null);
  // Stay pinned to the newest line, unless you scrolled up to read older ones.
  const stick = useRef(true);

  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    const ok = await onSend(text);
    setSending(false);
    if (ok) setText('');
  }

  return (
    <Panel style={{ marginTop: 4 }}>
      <H2>Chat</H2>
      <ScrollView ref={list} nestedScrollEnabled style={{ height: 240, marginBottom: 12 }}
        contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
        onContentSizeChange={() => { if (stick.current) list.current?.scrollToEnd({ animated: false }); }}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          stick.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 40;
        }}
        scrollEventThrottle={100}>
        {game.messages.length === 0 && (
          <T size={13} weight="semibold" color={colors.muted} style={{ textAlign: 'center' }}>No messages yet. Say hi!</T>
        )}
        {game.messages.map((m) => {
          if (m.kind === 'system') {
            return <T key={m.seq} size={13} weight="semibold" color={colors.muted} style={{ textAlign: 'center' }}>{m.text}</T>;
          }
          const mine = m.userId === game.you.userId;
          const clue = m.kind === 'clue';
          const fg = clue ? colors.paper : colors.ink;
          return (
            <View key={m.seq} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
              <Lifted radius={12} lift={clue ? 3 : 0} bg={clue ? colors.ink : mine ? colors.paper : colors.haze}
                innerStyle={{ paddingHorizontal: 10, paddingVertical: 6 }}>
                <T weight="bold" size={12} color={fg} style={{ opacity: 0.8 }}>{mine ? 'You' : m.nickname}{clue ? ' · clue' : ''}</T>
                <T weight={clue ? 'heavy' : 'regular'} size={clue ? 18 : 16} color={fg}>{m.text}</T>
              </Lifted>
            </View>
          );
        })}
      </ScrollView>
      <SendRow value={text} onChange={setText} onSend={send} placeholder="Message everyone" label="Message"
        max={CHAT_MAX} buttonLabel="Send" busy={sending} kind="secondary" />
    </Panel>
  );
}
