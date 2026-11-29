import type { GameMode } from '../lib/api';

// Host setting: how clues are given. Two radio buttons drawn as a segmented
// switch (real radios, so keyboards and screen readers work).
const OPTIONS: { value: GameMode; title: string; sub: string }[] = [
  { value: 'in-person', title: 'In person', sub: 'Say clues out loud' },
  { value: 'virtual', title: 'Virtual', sub: 'Type clues, chat' },
];

function ModeToggle({ mode, onChange, disabled = false }: {
  mode: GameMode;
  onChange: (mode: GameMode) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="mode-toggle" disabled={disabled}>
      <legend>How do you play?</legend>
      <div className="mode-options">
        {OPTIONS.map((o) => (
          <label key={o.value} className={`mode-option ${mode === o.value ? 'is-on' : ''}`}>
            <input type="radio" name="game-mode" value={o.value} checked={mode === o.value}
              onChange={() => onChange(o.value)} />
            <span className="mode-title">{o.title}</span>
            <span className="mode-sub">{o.sub}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default ModeToggle;
