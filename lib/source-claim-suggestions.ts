export type SourceClaimSuggestion = {
  field: 'claimedIssuer' | 'claimedOfficial' | 'documentDate';
  value: string;
  passage: string;
};

const labels: Array<{ field: SourceClaimSuggestion['field']; pattern: RegExp }> = [
  { field: 'claimedIssuer', pattern: /^(?:issuing agency|issuing office|court|probation office|parole office)\s*:\s*(.+)$/i },
  { field: 'claimedOfficial', pattern: /^(?:judge|judicial officer|probation officer|parole agent)\s*:\s*(.+)$/i },
  { field: 'documentDate', pattern: /^(?:issue date|document date|order date)\s*:\s*(.+)$/i },
];

const uncertain = /\[(?:[^\]]*\b(?:unclear|illegible|missing|unknown|not stated)\b[^\]]*)\]|\b(?:cannot read|unreadable)\b/i;

/** Labeled-line hints only. No hint confirms authorship, a signer, or a legal condition. */
export function sourceClaimSuggestions(text: string): SourceClaimSuggestion[] {
  const found: SourceClaimSuggestion[] = [];
  for (const rawLine of text.split(/\r?\n/).slice(0, 400)) {
    const passage = rawLine.trim();
    if (!passage || passage.length > 240 || uncertain.test(passage)) continue;
    for (const item of labels) {
      const match = item.pattern.exec(passage);
      if (!match) continue;
      const value = match[1].trim();
      if (!value || value.length > 160) break;
      if (item.field === 'documentDate') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) ||
          new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value) break;
      }
      if (!found.some((entry) => entry.field === item.field && entry.value === value)) found.push({ field: item.field, value, passage });
      break;
    }
    if (found.length >= 12) break;
  }
  return found;
}
