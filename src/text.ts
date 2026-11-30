/** Greedy word wrap; a single word longer than the limit (such as a long URL) keeps its own line. */
export function wrapText(text: string, limit: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > limit) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
}

/**
 * Resolve typed search text to one choice: an exact name first, then a single name starting
 * with the text, then a single name with a word starting with it. Ambiguous or unknown text
 * returns null so the caller can ask the user to pick a suggestion.
 */
export function matchChoice(choices: [string, string][], typed: string, locale: string): string | null {
  const query = typed.trim().toLocaleLowerCase(locale);
  if (!query) return null;
  const named = choices.map(([code, name]) => [code, name.toLocaleLowerCase(locale)] as const);
  const exact = named.find(([, name]) => name === query);
  if (exact) return exact[0];
  for (const test of [
    (name: string) => name.startsWith(query),
    (name: string) => name.split(/[\s(;,/-]+/).some(word => word.startsWith(query)),
  ]) {
    const found = named.filter(([, name]) => test(name));
    if (found.length === 1) return found[0][0];
    if (found.length > 1) return null;
  }
  return null;
}
