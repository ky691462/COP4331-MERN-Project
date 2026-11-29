// Every clue a player gave this round, oldest first, e.g. ["“Wild”", "“Roar”"].
// A skipped turn shows as a dash. Used on the voting cards (same as the website).
export function allClues(t: { clue: string | null; skipped: boolean; earlier: (string | null)[] }): string[] {
  const list = t.earlier.map((c) => (c ? `“${c}”` : '—'));
  if (t.clue) list.push(`“${t.clue}”`);
  else if (t.skipped) list.push('—');
  return list;
}
