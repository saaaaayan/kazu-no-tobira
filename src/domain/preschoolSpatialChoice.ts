import type { BankDiagram } from './questionBank.ts';
import { countingTokenArt } from './countingTokens.ts';

// The same toy may be written ロケット in a choice and ろけっと in the picture.
const hiragana=(value:string)=>value.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));

/** Match a pictured spatial answer to the exact toy in the question diagram.
 * Do not convert other text/numeric questions, and never add an unseen toy.
 * Grading keeps the original Japanese label, not the emoji glyph.
 */
export function preschoolSpatialChoiceEmoji(diagram: BankDiagram | undefined,
  answer: string): string | undefined {
  if (diagram?.kind !== 'countingBoard' ||
      !['vertical-position','position-row'].includes(diagram.arrangement??'')) return undefined;
  const token = diagram.rows.flatMap(row=>row.tokens)
    .find(candidate=>hiragana(countingTokenArt[candidate][1])===hiragana(answer));
  return token ? countingTokenArt[token][0] : undefined;
}

/** Keep the published stage-41 helper available for existing callers/tests. */
export const preschoolVerticalChoiceEmoji = preschoolSpatialChoiceEmoji;
