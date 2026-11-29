// ---------------------------------------------------------------------------
// Virtual mode pieces for the game screen (same as the website's
// components/ModeToggle.tsx and components/VirtualRound.tsx):
//  - ModeToggle: host picks In person or Virtual
//  - TurnList:   this round's clue list, in the random turn order
//  - TurnBanner: whose turn it is ("Ana is entering their clue…")
//  - ClueModal:  the pop-up that asks for your clue when it's your turn
//  - ChatDrawer: a Chat button that opens free chat in a sheet
// Everything updates through the game screen's normal polling.
// ---------------------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View,
  type ScrollViewInstance, type TextInputProps,
} from 'react-native';
import { Alert, Btn, Lifted, T } from '@/components/ui';
import { useApp } from '@/lib/app-context';
import { fonts } from '@/lib/colors';
import type { GameMode, GameState, TurnInfo } from '@/lib/api';

const CLUE_MAX = 40;
const CHAT_MAX = 200;

// Returns true when the action went through, so a box can clear itself.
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
        const status = t.clue ? `“${t.clue}”` : t.skipped ? 'Skipped' : t.isCurrent ? 'Entering…' : 'Waiting';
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

// ---------- Whose turn it is ----------
export function TurnBanner({ game, onOpenClue }: { game: GameState; onOpenClue: () => void }) {
  const { colors } = useApp();
  const [dot, setDot] = useState(0);
  const turn = game.turn;
  const waiting = !!turn && !turn.done && turn.currentUserId !== game.you.userId;
  // Three dots that light up one after another while someone is typing.
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setDot((d) => (d + 1) % 3), 400);
    return () => clearInterval(id);
  }, [waiting]);
  if (!turn) return null;

  const up = turn.order.find((t) => t.isCurrent);
  const mine = turn.currentUserId === game.you.userId;
  const fg = mine ? colors.paper : colors.ink;

  return (
    <Lifted radius={14} bg={mine ? colors.ink : colors.paper} style={{ marginBottom: 20 }}
      innerStyle={{ paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
        {turn.done ? (
          <T size={16} color={fg}>
            <T weight="heavy" size={16} color={fg}>All clues are in. </T>
            {game.you.isHost ? 'Open the vote when everyone’s ready.' : 'The host opens the vote next.'}
          </T>
        ) : mine ? (
          <T weight="heavy" size={17} color={fg}>It’s your turn!</T>
        ) : (
          <>
            <T size={16} color={fg}><T weight="heavy" size={16} color={fg}>{up?.nickname}</T> is entering their clue</T>
            <View style={{ flexDirection: 'row', gap: 3, marginLeft: 6 }} accessibilityElementsHidden>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg, opacity: i === dot ? 1 : 0.25 }} />
              ))}
            </View>
          </>
        )}
      </View>
      {mine && !turn.done && (
        <Pressable onPress={onOpenClue} accessibilityRole="button" accessibilityLabel="Enter your clue">
          <Lifted radius={10} bg={colors.paper} innerStyle={{ paddingHorizontal: 12, paddingVertical: 6 }}>
            <T weight="heavy" size={15}>Enter your clue</T>
          </Lifted>
        </Pressable>
      )}
    </Lifted>
  );
}

// A text box styled like the app's other fields.
function Box({ big = false, style, ...rest }: TextInputProps & { big?: boolean }) {
  const { colors } = useApp();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput placeholderTextColor={colors.muted} autoCorrect={false}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} {...rest}
      style={[{ flex: big ? undefined : 1, minWidth: 0, fontFamily: big ? fonts.bold : fonts.regular, fontSize: big ? 20 : 16,
        borderWidth: 2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: big ? 12 : 10, color: colors.ink,
        borderColor: focus ? colors.odd : colors.line, backgroundColor: focus ? colors.paper : colors.haze }, style]} />
  );
}

// ---------- Your-turn pop-up ----------
// Opens by itself when your turn comes. "Not yet" hides it; the banner's
// "Enter your clue" button brings it back.
export function ClueModal({ game, open, busy, error, onClose, onClue }: {
  game: GameState; open: boolean; busy: boolean; error: string | null; onClose: () => void; onClue: Send;
}) {
  const { colors } = useApp();
  const [text, setText] = useState('');
  const { isImpostor, word, hint } = game.you;

  async function send() {
    if (!text.trim() || busy) return;
    if (await onClue(text)) setText('');
  }

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, backgroundColor: 'rgba(4,3,26,0.6)', justifyContent: 'center', padding: 16 }}>
        <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <Lifted radius={20} lift={8} innerStyle={{ padding: 22 }}>
            <T weight="heavy" size={22} accessibilityRole="header" style={{ marginBottom: 12 }}>Your turn!</T>
            {/* A reminder of what you're hinting at, so you don't have to flip the card. */}
            <View style={{ borderRadius: 12, padding: 12, marginBottom: 14, backgroundColor: isImpostor ? colors.odd : colors.haze }}>
              {isImpostor ? (
                <T color={colors.oddInk}>
                  You’re the impostor. Theme: <T weight="heavy" color={colors.oddInk}>{game.theme.emoji} {game.theme.name}</T>
                  {game.settings.hints && hint ? <>. Hint: <T weight="heavy" color={colors.oddInk}>{hint}</T></> : null}. Blend in.
                </T>
              ) : (
                <T>Your word is <T weight="heavy">{word}</T>. Hint at it without saying it.</T>
              )}
            </View>
            <T weight="heavy" style={{ marginBottom: 6 }}>Enter your clue</T>
            <Box big value={text} onChangeText={setText} maxLength={CLUE_MAX} placeholder="One word"
              accessibilityLabel="Your clue" autoFocus returnKeyType="send" onSubmitEditing={send} />
            {!!error && <View style={{ marginTop: 12 }}><Alert kind="error">{error}</Alert></View>}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <Btn kind="secondary" label="Not yet" onPress={onClose} style={{ flex: 1 }} />
              <Btn label="Reveal clue" onPress={send} disabled={!text.trim()} busy={busy} style={{ flex: 1 }} />
            </View>
          </Lifted>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- Free chat, in a sheet ----------
// A Chat button in the corner (with a count of messages you haven't seen)
// opens the chat as a sheet from the bottom, like the website on a phone.
export function ChatDrawer({ game, onSend }: { game: GameState; onSend: Send }) {
  const { colors } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const lastSeq = game.messages.at(-1)?.seq ?? 0;
  // The newest line you've seen: set when you arrive and when you close the sheet.
  const [seenSeq, setSeenSeq] = useState(lastSeq);
  const list = useRef<ScrollViewInstance>(null);
  // Stay pinned to the newest line, unless you scrolled up to read older ones.
  const stick = useRef(true);

  const unread = open ? 0 : game.messages.filter(
    (m) => m.seq > seenSeq && m.kind === 'chat' && m.userId !== game.you.userId,
  ).length;

  function close() { setSeenSeq(lastSeq); setOpen(false); }

  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    const ok = await onSend(text);
    setSending(false);
    if (ok) setText('');
  }

  return (
    <>
      <Pressable onPress={() => { stick.current = true; setOpen(true); }} accessibilityRole="button"
        accessibilityLabel={unread ? `Open chat, ${unread} new` : 'Open chat'}
        style={{ position: 'absolute', right: 16, bottom: 16 }}>
        {({ pressed }) => (
          <Lifted radius={999} pressed={pressed} innerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10 }}>
            <T weight="heavy" size={16}>Chat</T>
            {unread > 0 && (
              <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, borderWidth: 2, borderColor: colors.line,
                backgroundColor: colors.odd, alignItems: 'center', justifyContent: 'center' }}>
                <T weight="heavy" size={12} color={colors.oddInk}>{unread > 9 ? '9+' : unread}</T>
              </View>
            )}
          </Lifted>
        )}
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close chat" />
          <View style={{ height: '72%', backgroundColor: colors.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20,
            borderTopWidth: 2, borderColor: colors.line, padding: 16, paddingBottom: 28 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <T weight="heavy" size={22} accessibilityRole="header">Chat</T>
              <Btn kind="secondary" label="Close" onPress={close} />
            </View>
            <ScrollView ref={list} style={{ flex: 1, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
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
                const fg = mine ? colors.paper : colors.ink;
                return (
                  <View key={m.seq} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%',
                    borderWidth: 2, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6,
                    backgroundColor: mine ? colors.ink : colors.haze }}>
                    <T weight="bold" size={12} color={fg} style={{ opacity: 0.8 }}>{mine ? 'You' : m.nickname}</T>
                    <T color={fg}>{m.text}</T>
                  </View>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Box value={text} onChangeText={setText} maxLength={CHAT_MAX} placeholder="Message everyone"
                accessibilityLabel="Message" returnKeyType="send" onSubmitEditing={send} submitBehavior="submit" />
              <Btn label="Send" onPress={send} disabled={sending || !text.trim()} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
