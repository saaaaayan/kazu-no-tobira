import type { ReactNode } from 'react';
import { splitRuby } from '../domain/ruby';

/** Native screens have no ruby layout: the reading follows in brackets. */
export function ruby(text: string): ReactNode {
  return splitRuby(text).map(part => part.reading ? part.base + '（' + part.reading + '）' : part.base).join('');
}
