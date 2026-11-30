export type WrapResult = {
  lines: string[];
  /** True when a single word was wider than the line and had to be split mid-word. */
  brokeWord: boolean;
};

/**
 * Greedy line breaking with measured widths. Explicit newlines are respected.
 * Words wider than `maxWidth` are split by character (and flagged).
 */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): WrapResult {
  const lines: string[] = [];
  let brokeWord = false;

  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/ +/).filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      if (measure(word) <= maxWidth) {
        line = word;
        continue;
      }
      // Word alone is too wide: split it by character.
      brokeWord = true;
      let chunk = '';
      for (const ch of word) {
        if (chunk && measure(chunk + ch) > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      line = chunk;
    }
    lines.push(line);
  }

  // Drop trailing empty lines from trailing newlines.
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return { lines, brokeWord };
}
