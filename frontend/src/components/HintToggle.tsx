// Host setting: does the impostor get a vague hint about the word each round?
// A real checkbox (so keyboards and screen readers work) drawn as an on/off switch.
function HintToggle({ on, onChange, disabled = false }: {
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`hint-toggle ${on ? 'is-on' : ''}`}>
      <input type="checkbox" role="switch" checked={on} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)} />
      <span className="hint-toggle-text">
        <span className="hint-toggle-title">Impostor hint</span>
        <span className="hint-toggle-sub">
          {on ? 'The impostor gets a vague hint about the word.' : 'Off: the impostor only sees the theme.'}
        </span>
      </span>
      <span className="hint-switch" aria-hidden="true"><span /></span>
    </label>
  );
}

export default HintToggle;
