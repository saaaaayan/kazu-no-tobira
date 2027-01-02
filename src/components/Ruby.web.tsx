import { createElement, type ReactNode } from 'react';
import { glue } from '../domain/glue';
import { LABEL_CLOSE, LABEL_OPEN, markLabels } from '../domain/letterLabels';
import { hasRuby, rubyBase, splitRuby } from '../domain/ruby';

const SQUARE = { display: 'inline-block', background: '#ffffff', color: '#27335d', border: '1.5px solid #27335d',
  borderRadius: 5, padding: '0 0.25em', margin: '0 0.12em', lineHeight: 1.35 } as const;

/** The text with each marked letter name in its white square. */
function squares(text: string, key: string): ReactNode[] {
  return text.split(new RegExp(`${LABEL_OPEN}(.)${LABEL_CLOSE}`))
    .map((piece, at) => at % 2 ? createElement('span', { key: key + at, style: SQUARE }, piece) : piece)
    .filter(node => node !== '');
}

/** Text with furigana above its kanji. Use inside a Text or an HTML element. */
export function ruby(written: string): ReactNode {
  // What must not be cut at the end of a line is joined here, where the text is put on the screen.
  const text = markLabels(glue(written));
  if (!hasRuby(text)) return text.includes(LABEL_OPEN) ? squares(text, 'l') : text;
  // A word written with spaces around it stays on one line: 「たし算」「直す」「3本」 are not cut
  // where the reading starts or ends. A long run without spaces is left to wrap.
  const spaced = /[ 　]/.test(text);
  return text.split(/([ 　、。・：]+)/).map((word, at) => {
    if (!hasRuby(word)) return word.includes(LABEL_OPEN) ? createElement('span', { key: 'w' + at }, ...squares(word, 'l')) : word;
    const nodes: ReactNode[] = [];
    let hour: ReactNode;
    splitRuby(word).forEach((part, index) => {
      if (!part.reading) { nodes.push(...squares(part.base, 'l' + index + '-')); return; }
      const read = createElement('ruby', { key: index }, part.base,
        createElement('rt', { style: { fontSize: '0.5em', fontWeight: 700, lineHeight: 1 } }, part.reading));
      // 50｜分《ぷん》: the number and its unit are never on two lines.
      const last = nodes[nodes.length - 1];
      const number = typeof last === 'string' ? /[0-9０-９□]+\u2060?$/.exec(last) : null;
      if (!number) { nodes.push(read); return; }
      nodes[nodes.length - 1] = (last as string).slice(0, number.index);
      const unit: ReactNode[] = [number[0], read];
      // 6時45分: the hour stays with its minutes.
      if (part.base === '分' && !nodes[nodes.length - 1] && hour) {
        const at = nodes.indexOf(hour);
        if (at >= 0 && at === nodes.length - 2) { nodes.splice(at, 2); unit.unshift(hour); nodes.push(''); }
      }
      const span = createElement('span', { key: 'n' + index, style: { whiteSpace: 'nowrap' } }, ...unit);
      if (part.base === '時') hour = span;
      nodes.push(span);
    });
    const equation = /[＋−×÷＝=]/.test(word);
    const short = equation || rubyBase(word).replaceAll('\u2060', '').length <= (word.includes('\u00a0') ? 14 : spaced ? 10 : 6);
    return createElement('span', { key: at, style: short ? { whiteSpace: 'nowrap' } : undefined }, ...nodes);
  });
}
