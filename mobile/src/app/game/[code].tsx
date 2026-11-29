import { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { Alert, Btn, Chip, CodeTiles, H1, H2, Lifted, Panel, Screen, T, Tag } from '@/components/ui';
import { ConfirmSheet, HintToggle, ThemePicker, TopBar } from '@/components/parts';
import { ChatDrawer, ClueModal, ModeToggle, TurnBanner, TurnList } from '@/components/virtual';
import {
  ApiError, castVote, finishVoting, getThemes, leaveGame, openVoting, sendChat, sendClue, setGameSettings, setGameTheme,
  skipTurn, startRound, WEB_URL, markReady, startClues, anotherPass,
  type GameMode, type GameState, type Theme,
} from '@/lib/api';
import { useApp, useHolidaySkin } from '@/lib/app-context';
import { useGame } from '@/lib/useGame';
import { allClues } from '@/lib/clues';

// One screen for the whole game; what it shows follows game.status:
// lobby -> reveal (see your word, give clues) -> voting -> results -> next round.
// In virtual mode the reveal step asks each player for a typed clue in turn
// (a pop-up on your turn), and a Chat button opens free chat at any step.
const TOO_LATE = 'The game moved on before that went through, so your screen has been updated.';

export default function GameScreen() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const { user, colors } = useApp();
  const { game, apply, gone, offline, refresh } = useGame(String(code).toUpperCase());
  // An action's error stays up only while the game is still on the screen it happened on.
  const [error, setError] = useState<{ msg: string; at: GameState['status'] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [themes, setThemes] = useState<Theme[]>([]);
  const [confirmLeave, setConfirmLeave] = useState(false);
  useHolidaySkin(game?.theme.id);

  useEffect(() => {
    getThemes().then((res) => setThemes(res.themes)).catch(() => { /* picker just won't show */ });
  }, []);

  if (!user) return <Redirect href="/login" />;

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
    setConfirmLeave(false);
    try { await leaveGame(String(code)); } catch { /* leaving anyway */ }
    router.replace('/home');
  }

  // Leave game asks first, so a stray tap doesn't drop you out of the room.
  const top = <TopBar actions={<Btn kind="ghost" small label="Leave game" onPress={() => setConfirmLeave(true)} />} />;

  if (gone) {
    return (
      <Screen top={top}>
        <H1 onStage>This game is over</H1>
        <T size={18} color={colors.onStageSoft} style={{ marginBottom: 20 }}>{gone}</T>
        <Btn kind="secondary" label="Back to home" onPress={() => router.replace('/home')} />
      </Screen>
    );
  }

  if (!game) {
    return <Screen top={top}><T size={18} color={colors.onStageSoft}>Loading the game…</T></Screen>;
  }

  const host = game.players.find((p) => p.isHost);
  const hostName = game.you.isHost ? 'you' : host?.nickname ?? 'the host';

  // The host's main button for each step, pinned to the bottom of the screen.
  // Players who aren't the host have nothing to press, so they get no bar.
  const voted = game.players.filter((p) => p.hasVoted).length;
  let main: { label: string; onPress: () => void; disabled?: boolean; kind?: 'secondary' } | null = null;
  if (game.you.isHost) {
    if (game.status === 'lobby') {
      main = { label: busy ? 'Dealing…' : 'Start game', onPress: () => act(() => startRound(game.code)), disabled: !game.canStart };
    } else if (game.status === 'reveal') {
      // Virtual: the vote opens only once everyone has given a clue (or was skipped).
      const cluesDone = !game.turn || game.turn.done;
      main = {
        label: !cluesDone ? 'Waiting for clues…' : game.turn ? 'Ready to vote' : 'Everyone’s given a clue: vote',
        onPress: () => act(() => openVoting(game.code)), disabled: !cluesDone,
      };
    } else if (game.status === 'voting' && voted < game.players.length) {
      main = { label: 'End the vote now', kind: 'secondary', onPress: () => act(() => finishVoting(game.code)) };
    } else if (game.status === 'results') {
      main = { label: busy ? 'Dealing…' : 'Play another round', onPress: () => act(() => startRound(game.code)), disabled: !game.canStart };
    }
  }
  const bottom = main && <Btn label={main.label} kind={main.kind} busy={busy} disabled={main.disabled} onPress={main.onPress} />;

  return (
    <Screen top={top} bottom={bottom}
      overlay={game.settings.mode === 'virtual'
        ? <ChatDrawer game={game} onSend={(text) => act(() => sendChat(game.code, text))} />
        : null}>
      <ConfirmSheet open={confirmLeave} title="Leave this game?"
        body={game.you.isHost
          ? 'You’ll be taken out of the room, and hosting passes to the next player.'
          : 'You’ll be taken out of the room. You can join again with the code between rounds.'}
        confirmLabel="Leave game" cancelLabel="Stay"
        onConfirm={doLeave} onCancel={() => setConfirmLeave(false)} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <Chip solid><T weight="heavy" size={15}>{game.theme.emoji} {game.theme.name}</T></Chip>
        <Chip><T weight="semibold" size={15} color={colors.onStage}>Room <T weight="heavy" size={15} color={colors.onStage}>{game.code}</T></T></Chip>
        {game.round > 0 && <Chip><T weight="semibold" size={15} color={colors.onStage}>Round {game.round}</T></Chip>}
      </View>

      {offline && <Alert kind="info">Reconnecting to the server…</Alert>}
      {!!error && error.at === game.status && <Alert kind="error">{error.msg}</Alert>}

      {game.status === 'lobby' && (
        <Lobby game={game} themes={themes} busy={busy} hostName={hostName}
          onTheme={(t) => act(() => setGameTheme(game.code, t))}
          onHints={(on) => act(() => setGameSettings(game.code, { hints: on }))}
          onMode={(m) => act(() => setGameSettings(game.code, { mode: m }))} />
      )}
      {game.status === 'reveal' && (
        <Reveal game={game} hostName={hostName} busy={busy}
          error={error && error.at === 'reveal' ? error.msg : null}
          onClue={(text) => act(() => sendClue(game.code, text))}
          onSkip={(id) => act(() => skipTurn(game.code, id))}
          onReady={() => act(() => markReady(game.code))}
          onStartClues={() => act(() => startClues(game.code))}
          onAgain={() => act(() => anotherPass(game.code))} />
      )}
      {game.status === 'voting' && (
        <Voting game={game} busy={busy} onVote={(id) => act(() => castVote(game.code, id))} />
      )}
      {game.status === 'results' && (
        <Results game={game} themes={themes} busy={busy} hostName={hostName}
          onTheme={(t) => act(() => setGameTheme(game.code, t))}
          onHints={(on) => act(() => setGameSettings(game.code, { hints: on }))}
          onMode={(m) => act(() => setGameSettings(game.code, { mode: m }))} />
      )}

      {/* Room under the last panel so the Chat button never covers it. */}
      {game.settings.mode === 'virtual' && <View style={{ height: 64 }} />}
    </Screen>
  );
}

// ---------- Lobby ----------
function Lobby({ game, themes, busy, hostName, onTheme, onHints, onMode }: {
  game: GameState; themes: Theme[]; busy: boolean; hostName: string;
  onTheme: (id: string) => void; onHints: (on: boolean) => void; onMode: (m: GameMode) => void;
}) {
  const { colors } = useApp();
  const missing = Math.max(0, game.minPlayers - game.players.length);
  // Same link as the website's QR: opens the site with the code filled in,
  // and the app's scanner understands it too.
  const joinUrl = `${WEB_URL}/home?join=${game.code}`;

  return (
    <>
      <H1 onStage>{game.you.isHost ? 'Your room is open' : 'You’re in!'}</H1>
      <T size={18} color={colors.onStageSoft} style={{ marginBottom: 20 }}>
        {game.you.isHost ? 'Share the code. Start when everyone’s here.' : `Waiting for ${hostName} to start the game.`}
      </T>

      <Panel piece>
        <H2>Room code</H2>
        <View style={{ gap: 16, alignItems: 'flex-start' }}>
          <CodeTiles code={game.code} />
          <Btn kind="secondary" label="Share code" onPress={() => Share.share({ message: `Join my Impostor game! Room code ${game.code}: ${joinUrl}` })} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Lifted radius={10} bg="#ffffff" innerStyle={{ padding: 6 }}>
              <QRCode value={joinUrl} size={112} color="#15133b" backgroundColor="#ffffff" />
            </Lifted>
            <T size={15} color={colors.muted} style={{ flex: 1 }}>Scan with a phone camera to join</T>
          </View>
        </View>
      </Panel>

      <Panel>
        <H2>Players <T weight="bold" size={16} color={colors.muted}>{game.players.length}/{game.maxPlayers}</T></H2>
        <PlayerList game={game} />
        {game.you.isHost ? (
          <>
            {themes.length > 0 && (
              <View style={{ marginTop: 18 }}>
                <ThemePicker themes={themes} value={game.theme.id} onChange={onTheme} disabled={busy} />
              </View>
            )}
            <ModeToggle mode={game.settings.mode} onChange={onMode} disabled={busy} />
            <HintToggle on={game.settings.hints} onChange={onHints} disabled={busy} />
            {missing > 0 && (
              <T size={15} color={colors.muted}>
                Need {missing} more {missing === 1 ? 'player' : 'players'} to start (minimum {game.minPlayers}).
              </T>
            )}
          </>
        ) : (
          <>
            <T size={15} color={colors.muted} style={{ marginTop: 12 }}>The host picks the theme and starts the round.</T>
            <HintsNote game={game} />
          </>
        )}
      </Panel>
    </>
  );
}

// ---------- Reveal ----------
// In person: clues are said out loud. Virtual: players type them in turn.
function Reveal({ game, hostName, busy, error, onClue, onSkip, onReady, onStartClues, onAgain }: {
  game: GameState; hostName: string; busy: boolean; error: string | null;
  onClue: (text: string) => Promise<boolean>; onSkip: (userId: string) => void;
  onReady: () => void; onStartClues: () => void; onAgain: () => void;
}) {
  const { colors } = useApp();
  const [shown, setShown] = useState(false); // hidden so neighbors can't peek
  // Virtual: you can tap Ready only after you've looked at your card once.
  const [seen, setSeen] = useState(false);
  const { isImpostor, word } = game.you;
  const impostorCard = shown && isImpostor;
  const virtual = game.settings.mode === 'virtual' && game.turn !== null;
  const myTurn = virtual && game.turn!.currentUserId === game.you.userId;
  const up = virtual ? game.turn!.order.find((t) => t.isCurrent) : undefined;
  // The clue pop-up opens by itself on your turn. "Not yet" hides it for this round.
  const [hiddenFor, setHiddenFor] = useState<number | null>(null);
  const clueOpen = myTurn && hiddenFor !== game.round;

  return (
    <>
      <H1 onStage>Your secret</H1>
      <T size={18} color={colors.onStageSoft} style={{ marginBottom: 20 }}>
        {virtual
          ? 'Tap the card to see it. Players take turns in a random order, and a pop-up asks for your clue when it’s yours.'
          : 'Tap the card to see it. Then take turns giving a one-word clue out loud.'}
      </T>

      {virtual && (
        <>
          <TurnBanner game={game} seen={seen} busy={busy} onReady={onReady} onStartClues={onStartClues}
            onOpenClue={() => setHiddenFor(null)} />
          <ClueModal game={game} open={clueOpen} busy={busy} error={clueOpen ? error : null}
            onClose={() => setHiddenFor(game.round)} onClue={onClue} />
        </>
      )}

      <Pressable onPress={() => { setShown(!shown); setSeen(true); }} accessibilityRole="button"
        accessibilityLabel={shown ? 'Hide your word' : 'Show your word'} accessibilityState={{ selected: shown }}
        style={{ alignSelf: 'center', width: '82%', maxWidth: 320, marginBottom: 26 }}>
        <Lifted radius={22} lift={8} bg={impostorCard ? colors.odd : colors.paper}
          style={{ transform: [{ rotate: impostorCard ? '-6deg' : '-2deg' }, { translateY: impostorCard ? -6 : 0 }] }}
          innerStyle={{ aspectRatio: 3 / 4, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 10, borderWidth: 3 }}>
          {!shown && (
            <View style={{ width: '100%', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.line, borderRadius: 14, paddingVertical: 40, backgroundColor: colors.haze, alignItems: 'center' }}>
              <T weight="heavy" size={20}>Tap to reveal</T>
            </View>
          )}
          {shown && (
            <>
              <T weight="bold" size={13} color={impostorCard ? colors.oddInk : colors.ink} style={{ letterSpacing: 1.2 }}>
                {isImpostor ? 'YOU ARE' : 'YOUR WORD'}
              </T>
              <T weight="heavy" size={36} color={impostorCard ? colors.oddInk : colors.ink} style={{ textAlign: 'center', lineHeight: 40 }}>
                {isImpostor ? 'the impostor' : word}
              </T>
              <T weight="semibold" size={15} color={impostorCard ? colors.oddInk : colors.ink} style={{ textAlign: 'center' }}>
                {isImpostor ? `Theme: ${game.theme.emoji} ${game.theme.name}. Blend in.` : 'Don’t say it! Hint at it.'}
              </T>
              {isImpostor && game.settings.hints && (
                <View style={{ width: '100%', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.oddInk, borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.35)', paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center' }}>
                  <T weight="bold" size={11} color={colors.oddInk} style={{ letterSpacing: 1.2 }}>YOUR HINT</T>
                  <T weight="bold" size={17} color={colors.oddInk} style={{ textAlign: 'center' }}>
                    {game.you.hint ?? 'No hint for this word. Bluff!'}
                  </T>
                </View>
              )}
            </>
          )}
        </Lifted>
      </Pressable>

      <Panel>
        <H2>
          {virtual ? `Round ${game.round} clues` : `Round ${game.round}`}
          {virtual && game.turn!.pass > 1 ? <T weight="bold" size={16} color={colors.muted}>  clue round {game.turn!.pass}</T> : null}
        </H2>
        {virtual ? (
          <>
            <TurnList turn={game.turn!} youId={game.you.userId} />
            {/* The host can move past a player who isn't answering. */}
            {game.you.isHost && up && !myTurn && (
              <View style={{ alignSelf: 'flex-start' }}>
                <Btn kind="secondary" label={`Skip ${up.nickname}`} disabled={busy} onPress={() => onSkip(up.userId)} />
              </View>
            )}
            {/* After every turn the host can ask for one more pass of clues. */}
            {game.you.isHost && game.turn!.done && (
              <View style={{ alignSelf: 'flex-start' }}>
                <Btn kind="secondary" label="Another round of clues" disabled={busy} onPress={onAgain} />
              </View>
            )}
          </>
        ) : (
          <PlayerList game={game} />
        )}
        <T size={15} color={colors.muted} style={{ marginTop: 12 }}>
          {game.you.isHost
            ? 'When everyone has given a clue, open the vote with the button below.'
            : `When everyone has given a clue, ${hostName} opens the vote.`}
        </T>
      </Panel>
    </>
  );
}

// ---------- Voting ----------
function Voting({ game, busy, onVote }: {
  game: GameState; busy: boolean; onVote: (id: string) => void;
}) {
  const { colors } = useApp();
  const voted = game.players.filter((p) => p.hasVoted).length;
  const others = game.players.filter((p) => p.userId !== game.you.userId);

  return (
    <>
      <H1 onStage>Who’s the impostor?</H1>
      <T size={18} color={colors.onStageSoft} style={{ marginBottom: 20 }}>
        {game.you.vote ? 'Vote counted. You can change it until everyone has voted.' : 'Pick the player you think didn’t know the word.'}
      </T>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', marginBottom: 20 }}>
        {others.map((p) => {
          const mine = game.you.vote === p.userId;
          // Virtual mode: show what each player typed, to help you decide.
          const t = game.turn?.order.find((x) => x.userId === p.userId);
          return (
            <Pressable key={p.userId} onPress={() => onVote(p.userId)} disabled={busy} style={{ width: '48%' }}
              accessibilityRole="button" accessibilityState={{ selected: mine, disabled: busy }}
              accessibilityLabel={`Vote for ${p.nickname}${mine ? ', your vote' : ''}`}>
              {({ pressed }) => (
                <Lifted radius={14} pressed={pressed} bg={mine ? colors.ink : colors.paper}
                  style={mine ? { transform: [{ rotate: '-2deg' }, { translateY: -3 }] } : undefined}
                  innerStyle={{ minHeight: 96, padding: 14, justifyContent: 'space-between' }}>
                  <T weight="heavy" size={19} color={mine ? colors.paper : colors.ink}>{p.nickname}</T>
                  {t && (
                    <T weight="heavy" size={16} color={mine ? colors.paper : colors.ink}>
                      {allClues(t).join(' · ') || 'No clue'}
                    </T>
                  )}
                  <T weight="bold" size={13} color={mine ? colors.paper : colors.muted}>{mine ? 'Your vote' : 'Vote'}</T>
                </Lifted>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}
        accessible accessibilityLabel={`${voted} of ${game.players.length} have voted`}>
        <T size={17} color={colors.onStage}><T weight="heavy" size={17} color={colors.onStage}>{voted} of {game.players.length}</T> have voted</T>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {game.players.map((p) => (
            <View key={p.userId} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.onStage, backgroundColor: p.hasVoted ? colors.onStage : 'transparent' }} />
          ))}
        </View>
      </View>
    </>
  );
}

// ---------- Results ----------
function Results({ game, themes, busy, hostName, onTheme, onHints, onMode }: {
  game: GameState; themes: Theme[]; busy: boolean; hostName: string;
  onTheme: (id: string) => void; onHints: (on: boolean) => void; onMode: (m: GameMode) => void;
}) {
  const { colors } = useApp();
  const r = game.result!;
  const youWereIt = r.impostorId === game.you.userId;
  const nameOf = (id: string | null) => game.players.find((p) => p.userId === id)?.nickname ?? '—';
  const most = Math.max(1, ...r.votes.map((v) => v.votes));
  const ranking = [...game.players].sort((a, b) => b.score - a.score);

  return (
    <>
      <H1 onStage>{r.caught ? 'Impostor caught!' : 'The impostor got away!'}</H1>
      <T size={18} color={colors.onStageSoft} style={{ marginBottom: 20 }}>
        {youWereIt ? 'You were' : <T weight="heavy" size={18} color={colors.onStage}>{r.impostorNickname}</T>}
        {youWereIt ? '' : ' was'} the impostor. The word was <T weight="heavy" size={18} color={colors.onStage}>{r.word}</T>.
        {r.hint ? <> The impostor’s hint was <T weight="heavy" size={18} color={colors.onStage}>“{r.hint}”</T>.</> : null}
      </T>

      <Panel piece>
        <H2>Votes</H2>
        <View style={{ gap: 14 }}>
          {r.votes.map((v) => {
            const isImp = v.userId === r.impostorId;
            return (
              <View key={v.userId} accessible accessibilityLabel={`${v.nickname}${isImp ? ', impostor' : ''}: ${v.votes} votes, voted for ${nameOf(v.votedFor)}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <T weight="heavy">{v.nickname}</T>{isImp && <Tag label="Impostor" odd />}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, height: 14, borderRadius: 999, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.haze, overflow: 'hidden' }}>
                    <View style={{ width: `${(v.votes / most) * 100}%`, height: '100%', backgroundColor: isImp ? colors.odd : colors.ink }} />
                  </View>
                  <T weight="heavy" style={{ width: 22, textAlign: 'right' }}>{v.votes}</T>
                </View>
                <T size={13} color={colors.muted}>voted for {nameOf(v.votedFor)}</T>
              </View>
            );
          })}
        </View>
      </Panel>

      <Panel>
        <H2>Scores</H2>
        {ranking.map((p, i) => (
          <View key={p.userId} style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: colors.haze }}>
            <T weight="heavy" color={colors.muted} style={{ width: 26 }}>{i + 1}</T>
            <T weight="semibold" style={{ flex: 1 }}>{p.nickname}{p.userId === game.you.userId ? ' (you)' : ''}</T>
            <T weight="heavy">{p.score}</T>
          </View>
        ))}
        <T size={14} color={colors.muted} style={{ marginTop: 12 }}>
          Catch the impostor: +1 for each correct vote. Impostor escapes: +2.
        </T>
        {game.you.isHost ? (
          <>
            {themes.length > 0 && (
              <View style={{ marginTop: 18 }}>
                <ThemePicker themes={themes} value={game.theme.id} onChange={onTheme} disabled={busy} />
              </View>
            )}
            <ModeToggle mode={game.settings.mode} onChange={onMode} disabled={busy} />
            <HintToggle on={game.settings.hints} onChange={onHints} disabled={busy} />
            {!game.canStart && <T size={14} color={colors.muted}>Need at least {game.minPlayers} players for another round.</T>}
          </>
        ) : (
          <>
            <T size={15} color={colors.muted} style={{ marginTop: 12 }}>Waiting for {hostName} to start the next round. New players can join now.</T>
            <HintsNote game={game} />
          </>
        )}
      </Panel>
    </>
  );
}

// Lets players (not just the host) see the host's settings.
function HintsNote({ game }: { game: GameState }) {
  const { colors } = useApp();
  return (
    <T size={15} color={colors.muted} style={{ marginTop: 8 }}>
      Impostor hint: <T weight="heavy" size={15} color={colors.muted}>{game.settings.hints ? 'on' : 'off'}</T>
      {' · '}Clues: <T weight="heavy" size={15} color={colors.muted}>{game.settings.mode === 'virtual' ? 'typed (virtual)' : 'out loud (in person)'}</T>
    </T>
  );
}

function PlayerList({ game }: { game: GameState }) {
  const { colors } = useApp();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityLabel="Players in room">
      {game.players.map((p) => (
        <View key={p.userId} style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.haze, paddingHorizontal: 10, paddingVertical: 4 }}>
          <T weight="bold">{p.nickname}</T>
          {p.isHost && <Tag label="Host" />}
        </View>
      ))}
    </View>
  );
}
