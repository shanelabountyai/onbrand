// Whole-token text matching (PRD 5.9). Tokens are maximal runs of ASCII letters and digits; everything
// else, accented letters included, separates tokens. No regular expressions: offsets are UTF-16 units.
export type Token = { start: number; end: number; text: string };
export type Match = { start: number; end: number; matched: string };

function isAlnum(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

export function tokenize(s: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    if (!isAlnum(s.charCodeAt(i))) {
      i += 1;
      continue;
    }
    const start = i;
    let lower = '';
    while (i < s.length && isAlnum(s.charCodeAt(i))) {
      const c = s.charCodeAt(i);
      lower += String.fromCharCode(c >= 65 && c <= 90 ? c + 32 : c);
      i += 1;
    }
    out.push({ start, end: i, text: lower });
  }
  return out;
}

export const phraseTokens = (phrase: string): string[] => tokenize(phrase).map((t) => t.text);

// Left to right, non-overlapping, contiguous tokens in one text.
export function findPhrase(text: string, phrase: string[]): Match[] {
  const out: Match[] = [];
  if (phrase.length === 0) return out;
  const t = tokenize(text);
  let i = 0;
  while (i + phrase.length <= t.length) {
    let same = true;
    for (let k = 0; k < phrase.length; k += 1) {
      if (t[i + k]!.text !== phrase[k]) {
        same = false;
        break;
      }
    }
    if (same) {
      out.push({ start: t[i]!.start, end: t[i + phrase.length - 1]!.end, matched: phrase.join(' ') });
      i += phrase.length;
    } else {
      i += 1;
    }
  }
  return out;
}

// Offsets of every '!' in a text.
export function exclamationOffsets(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 33) out.push(i);
  return out;
}

// Font names: ASCII lowercase, trimmed, runs of spaces collapsed to one.
export function normalizeFont(s: string): string {
  let out = '';
  let pendingSpace = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c === 32 || c === 9 || c === 10 || c === 13) {
      pendingSpace = out.length > 0;
      continue;
    }
    if (pendingSpace) out += ' ';
    pendingSpace = false;
    out += String.fromCharCode(c >= 65 && c <= 90 ? c + 32 : c);
  }
  return out;
}
