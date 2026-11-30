import type { Theme } from '../lib/api';

// Word theme choice shown as tiles. Holiday themes are listed separately and
// the one that's in season is marked.
function ThemePicker({ themes, value, onChange, disabled = false, name = 'theme' }: {
  themes: Theme[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  name?: string;
}) {
  const general = themes.filter((t) => t.kind !== 'holiday');
  const holidays = [...themes.filter((t) => t.kind === 'holiday')]
    .sort((a, b) => Number(b.inSeason) - Number(a.inSeason));

  const option = (t: Theme) => (
    <label key={t.id} className={`theme-opt ${value === t.id ? 'is-on' : ''}`}>
      <input type="radio" name={name} value={t.id} checked={value === t.id}
        disabled={disabled} onChange={() => onChange(t.id)} />
      <span className="theme-emoji" aria-hidden="true">{t.emoji}</span>
      <span className="theme-name">{t.name}</span>
      {t.inSeason && <span className="theme-badge">In season</span>}
    </label>
  );

  return (
    <fieldset className="theme-picker" disabled={disabled}>
      <legend>Word theme</legend>
      <div className="theme-grid">{general.map(option)}</div>
      {holidays.length > 0 && (
        <>
          <p className="theme-sub">Holidays <span>(the whole game dresses up)</span></p>
          <div className="theme-grid">{holidays.map(option)}</div>
        </>
      )}
    </fieldset>
  );
}

// Same size as the real picker, shown while the themes are still loading.
// Lighthouse: without it the picker pops in a moment after the page draws and
// pushes the nickname box and button down, which counts as layout shift (CLS).
// The counts match the backend's list (10 everyday themes, 5 holidays, one in season).
export function ThemePickerPlaceholder() {
  const tile = (i: number, badge = false) => (
    <span key={i} className="theme-opt theme-opt-placeholder">
      <span className="theme-emoji">&nbsp;</span>
      <span className="theme-name">&nbsp;</span>
      {badge && <span className="theme-badge">&nbsp;</span>}
    </span>
  );
  return (
    <div className="theme-picker" aria-busy="true">
      <p className="theme-legend">Word theme</p>
      <div className="theme-grid" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => tile(i))}</div>
      <p className="theme-sub" aria-hidden="true">&nbsp;</p>
      <div className="theme-grid" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => tile(i, i === 0))}</div>
    </div>
  );
}

export default ThemePicker;
