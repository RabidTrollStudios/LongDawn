// Number formatting for the screen.
export function fmtPeople(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString('en-US');
}

// Per mille as a percentage with one decimal.
export function fmtPct(perMille: number): string {
  return `${(perMille / 10).toFixed(1)}%`;
}

export function fmtWage(n: number): string {
  return `${n.toLocaleString('en-US')}/wk`;
}

// A 0-1000 score shown out of 100.
export function fmtScore(v: number): string {
  return `${Math.round(v / 10)}`;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
