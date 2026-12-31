import { createElement, type ReactNode } from 'react';
import { hasRuby, rubyBase, splitRuby } from '../domain/ruby';

/** Text with furigana above its kanji. Use inside a Text or an HTML element. */
export function ruby(text: string): ReactNode {
  if (!hasRuby(text)) return text;
  // A word written with spaces around it stays on one line: 「たし算」「直す」「3本」 are not cut
  // where the reading starts or ends. A long run without spaces is left to wrap.
  const spaced = /[ 　]/.test(text);
  return text.split(/([ 　、。・：]+)/).map((word, at) => {
    if (!hasRuby(word)) return word;
    const nodes = splitRuby(word).map((part, index) => part.reading
      ? createElement('ruby', { key: index }, part.base,
        createElement('rt', { style: { fontSize: '0.5em', fontWeight: 700, lineHeight: 1 } }, part.reading))
      : part.base);
    const short = rubyBase(word).length <= (spaced ? 10 : 6);
    return createElement('span', { key: at, style: short ? { whiteSpace: 'nowrap' } : undefined }, ...nodes);
  });
}
