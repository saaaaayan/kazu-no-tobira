import { createElement, type ReactNode } from 'react';
import { hasRuby, splitRuby } from '../domain/ruby';

/** Text with furigana above its kanji. Use inside a Text or an HTML element. */
export function ruby(text: string): ReactNode {
  if (!hasRuby(text)) return text;
  return splitRuby(text).map((part, index) => part.reading
    ? createElement('ruby', { key: index }, part.base,
      createElement('rt', { style: { fontSize: '0.5em', fontWeight: 700, lineHeight: 1 } }, part.reading))
    : part.base);
}
