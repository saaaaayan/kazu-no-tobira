import { createElement, type ReactNode } from 'react';
import { hasRuby, splitRuby } from '../domain/ruby';

/** Text with furigana above its kanji. Use inside a Text or an HTML element. */
export function ruby(text: string): ReactNode {
  if (!hasRuby(text)) return text;
  const nodes: ReactNode[] = [];
  let number = '';
  splitRuby(text).forEach((part, index, parts) => {
    if (!part.reading) {
      // A number right before a counter with a reading is held back, to stay on its line.
      number = parts[index + 1]?.reading ? /[0-9０-９]+$/.exec(part.base)?.[0] ?? '' : '';
      nodes.push(part.base.slice(0, part.base.length - number.length));
      return;
    }
    const word = createElement('ruby', { key: index }, part.base,
      createElement('rt', { style: { fontSize: '0.5em', fontWeight: 700, lineHeight: 1 } }, part.reading));
    nodes.push(number ? createElement('span', { key: 'n' + index, style: { whiteSpace: 'nowrap' } }, number, word) : word);
    number = '';
  });
  return nodes;
}
