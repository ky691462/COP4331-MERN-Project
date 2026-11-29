import { useState, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useApp } from '@/lib/app-context';
import type { Theme } from '@/lib/api';
import { PASSWORD_RULES } from '@/lib/password';
import { Btn, Lifted, Panel, T, Wordmark } from './ui';

// Top bar for logged-in screens, same as the website on a phone: one slim row
// with the logo, any extra actions (e.g. Leave game) and a Menu button.
// The menu opens underneath with your name, the light/dark toggle and Log out.
export function TopBar({ actions }: { actions?: ReactNode }) {
  const { mode, toggleMode, signOut, user, colors } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <View style={{ marginBottom: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Wordmark size={12} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {actions}
          <Btn kind="ghost" small label={menuOpen ? '✕' : '☰'} accessibilityLabel="Menu"
            onPress={() => setMenuOpen(!menuOpen)} style={{ minWidth: 42, alignItems: 'center' }} />
        </View>
      </View>
      {menuOpen && (
        <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 2, borderTopColor: colors.onStageSoft,
          flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          {user && (
            <T size={15} color={colors.onStage}>
              Logged in as <T weight="bold" size={15} color={colors.onStage}>{user.firstName} {user.lastName}</T>
            </T>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn kind="ghost" small label={mode === 'dark' ? '☀ Light' : '☾ Dark'}
              accessibilityLabel={`Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`} onPress={toggleMode} />
            <Btn kind="ghost" small label="Log out" onPress={() => signOut()} />
          </View>
        </View>
      )}
    </View>
  );
}

// A yes/no question in a pop-up card over the dimmed game table, e.g. "Leave this game?".
// Same look as the website's confirm: a game-piece card with Cancel and the action side by side.
// Android's back button counts as Cancel.
export function ConfirmSheet({ open, title, body, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel }: {
  open: boolean; title: string; body: string; confirmLabel: string; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void;
}) {
  const { colors } = useApp();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable onPress={onCancel} accessibilityLabel={cancelLabel}
        style={{ flex: 1, backgroundColor: 'rgba(4,3,26,0.6)', justifyContent: 'center', padding: 16 }}>
        {/* Taps on the card itself must not close it, so it catches its own touches. */}
        <Pressable onPress={() => {}} accessible={false} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <Lifted radius={20} lift={8} innerStyle={{ padding: 22 }}>
            <T weight="heavy" size={22} accessibilityRole="header" style={{ lineHeight: 26, marginBottom: 10 }}>{title}</T>
            <T color={colors.muted} style={{ marginBottom: 20 }}>{body}</T>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Btn kind="secondary" label={cancelLabel} onPress={onCancel} style={{ flex: 1 }} />
              <Btn label={confirmLabel} onPress={onConfirm} style={{ flex: 1 }} />
            </View>
          </Lifted>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Login/register frame, same as the website on a phone: the logo and dealt cards
// on the game table, then the form on a sheet that runs to the bottom of the
// screen, with the light/dark button in the sheet's corner.
// Use inside <Screen edge>.
const CARDS = ['pizza', 'pizza', 'pizza', 'pasta', 'pizza'];
export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  const { colors, mode, toggleMode } = useApp();
  const next = mode === 'dark' ? 'light' : 'dark';
  return (
    <>
      <View style={{ paddingHorizontal: 16, paddingTop: 32, paddingBottom: 40, gap: 20 }}>
        <Wordmark size={24} />
        <T size={17} color={colors.onStageSoft} style={{ maxWidth: 300 }}>
          Everyone gets the same word except one player. Talk it out and find them.
        </T>
        <View style={{ flexDirection: 'row', gap: 8, paddingTop: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {CARDS.map((w, i) => {
            const odd = w !== 'pizza';
            return (
              <Lifted key={i} radius={10} bg={odd ? colors.odd : colors.paper}
                style={{ transform: [{ rotate: odd ? '-8deg' : i % 2 ? '2deg' : '-2deg' }, { translateY: odd ? -8 : 0 }] }}
                innerStyle={{ width: 56, height: 74, alignItems: 'center', justifyContent: 'center' }}>
                <T weight="bold" size={12} color={odd ? colors.oddInk : colors.ink}>{w}</T>
              </Lifted>
            );
          })}
        </View>
      </View>
      <View style={{ flexGrow: 1, backgroundColor: colors.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 72, paddingBottom: 48 }}>
        <Btn kind="ghost" color={colors.ink} label={mode === 'dark' ? '☀ Light' : '☾ Dark'}
          accessibilityLabel={`Switch to ${next} mode`} onPress={toggleMode}
          style={{ position: 'absolute', top: 16, right: 16 }} />
        <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center' }}>
          <T weight="heavy" size={30} accessibilityRole="header" style={{ marginBottom: 14, lineHeight: 34 }}>{title}</T>
          {children}
        </View>
      </View>
    </>
  );
}

export function PasswordChecklist({ password }: { password: string }) {
  const { colors } = useApp();
  return (
    <View style={{ marginTop: -6, marginBottom: 16, gap: 4 }} accessibilityLabel="Password requirements">
      {PASSWORD_RULES.map((r) => {
        const met = r.test(password);
        return (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            accessible accessibilityLabel={`${r.label}, ${met ? 'done' : 'not yet'}`}>
            <View style={{
              width: 18, height: 18, borderRadius: 5, borderWidth: 2, borderColor: colors.line,
              backgroundColor: met ? colors.okBg : colors.haze, alignItems: 'center', justifyContent: 'center',
            }}>
              {met && <T weight="heavy" size={11} color={colors.okText} style={{ lineHeight: 13 }}>✓</T>}
            </View>
            <T size={14} color={met ? colors.ink : colors.muted}>{r.label}</T>
          </View>
        );
      })}
    </View>
  );
}

export function ThemePicker({ themes, value, onChange, disabled = false }: {
  themes: Theme[]; value: string; onChange: (id: string) => void; disabled?: boolean;
}) {
  const { colors } = useApp();
  const general = themes.filter((t) => t.kind !== 'holiday');
  const holidays = themes.filter((t) => t.kind === 'holiday').sort((a, b) => Number(b.inSeason) - Number(a.inSeason));

  const option = (t: Theme) => {
    const on = value === t.id;
    return (
      <Pressable key={t.id} onPress={() => onChange(t.id)} disabled={disabled}
        accessibilityRole="radio" accessibilityState={{ checked: on, disabled }}
        accessibilityLabel={`${t.name}${t.inSeason ? ', in season' : ''}`}
        style={{ width: '48%', opacity: disabled ? 0.75 : 1 }}>
        <Lifted radius={10} lift={on ? 4 : 0} bg={on ? colors.paper : colors.haze}
          style={on ? { transform: [{ translateY: -2 }] } : undefined}
          innerStyle={{ paddingHorizontal: 10, paddingVertical: 8, minHeight: 64 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={20}>{t.emoji}</T>
            {on && (
              <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                <T weight="heavy" size={11} color={colors.paper} style={{ lineHeight: 14 }}>✓</T>
              </View>
            )}
          </View>
          <T weight="bold" size={15}>{t.name}</T>
          {t.inSeason && (
            <View style={{ alignSelf: 'flex-start', backgroundColor: colors.okBg, borderRadius: 4, paddingHorizontal: 5, marginTop: 2 }}>
              <T weight="heavy" size={10} color={colors.okText} style={{ letterSpacing: 0.5 }}>IN SEASON</T>
            </View>
          )}
        </Lifted>
      </Pressable>
    );
  };

  return (
    <View style={{ marginBottom: 16 }} accessibilityRole="radiogroup" accessibilityLabel="Word theme">
      <T weight="bold" size={15} style={{ marginBottom: 8 }}>Word theme</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>{general.map(option)}</View>
      {holidays.length > 0 && (
        <>
          <T weight="bold" size={14} style={{ marginTop: 14, marginBottom: 8 }}>
            Holidays <T size={14} color={colors.muted}>(the whole game dresses up)</T>
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>{holidays.map(option)}</View>
        </>
      )}
    </View>
  );
}

export { Panel };

// Host setting: does the impostor get a vague hint about the word each round?
// Same look as the website's switch: a lifted tile with an on/off pill.
export function HintToggle({ on, onChange, disabled = false }: {
  on: boolean; onChange: (on: boolean) => void; disabled?: boolean;
}) {
  const { colors } = useApp();
  return (
    <Pressable onPress={() => onChange(!on)} disabled={disabled}
      accessibilityRole="switch" accessibilityState={{ checked: on, disabled }} accessibilityLabel="Impostor hint"
      style={{ marginBottom: 16, opacity: disabled ? 0.75 : 1 }}>
      <Lifted radius={10} lift={on ? 4 : 0} bg={on ? colors.paper : colors.haze}
        innerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
        <View style={{ flex: 1 }}>
          <T weight="bold" size={15}>Impostor hint</T>
          <T size={13} color={colors.muted}>
            {on ? 'The impostor gets a vague hint about the word.' : 'Off: the impostor only sees the theme.'}
          </T>
        </View>
        <View style={{ width: 48, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.line, padding: 2,
          backgroundColor: on ? colors.ink : colors.paper, alignItems: on ? 'flex-end' : 'flex-start' }}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? colors.paper : colors.ink }} />
        </View>
      </Lifted>
    </Pressable>
  );
}
