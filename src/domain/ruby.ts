// Furigana written as ｜漢字《かんじ》 (owner, 2026-12-28). The bar is required,
// so ordinary text containing 《》 is left alone.
const RUBY = /｜([^｜《》]+)《([^｜《》]+)》/g;

export type RubyPart = { base: string; reading?: string };

export function splitRuby(text: string): RubyPart[] {
  const parts: RubyPart[] = [];
  let last = 0;
  for (const match of text.matchAll(RUBY)) {
    if (match.index > last) parts.push({ base: text.slice(last, match.index) });
    parts.push({ base: match[1], reading: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ base: text.slice(last) });
  return parts;
}

export const hasRuby = (text: string) => text.search(RUBY) >= 0;
/** What is printed on the line, without the small readings. */
export const rubyBase = (text: string) => text.replace(RUBY, '$1');
/** What is read aloud: each word once, by its reading. */
export const rubyReading = (text: string) => text.replace(RUBY, '$2');
