/** Simple whole-number arithmetic is shown in the app's own font, like the
 * sentence around it. Fractions, roots, letters and signed numbers keep the
 * mathematical typesetting. Presentation only: answers never depend on this.
 * Returns undefined when the formula needs typesetting.
 */
export function plainArithmetic(source: string, afterOperand = false): string | undefined {
  const text = source.replaceAll('\\times', '×').replaceAll('\\div', '÷').trim();
  if (!/^[0-9 +＋\-−=＝×÷？?]+$/.test(text) || !/[0-9]/.test(text)) return undefined;
  const signed = afterOperand ? /[=＝+＋×÷\-−]\s*[\-−]/ : /(^|[=＝+＋×÷\-−])\s*[\-−]/;
  if (signed.test(text)) return undefined;
  return text.replace(/\s*([+＋\-−=＝×÷])\s*/g, (_, sign: string) =>
    ' ' + ({ '+': '＋', '-': '−', '=': '＝' }[sign] ?? sign) + ' ').trim();
}

/** Whether a formula follows an empty square, ignoring the spaces between them. */
export function followsSquare(parts: readonly { kind: string; text: string }[], index: number): boolean {
  return parts.slice(0, index).reverse().find(part => part.kind !== 'text' || part.text.trim())?.kind === 'square';
}

/** The whole line as one string when nothing in it needs its own box (an empty
 * square or a typeset formula), so that prose and arithmetic wrap together.
 */
export function plainLine(parts: readonly ({ kind: 'text' | 'square'; text: string } | { kind: 'math'; text: string; latex: string })[]): string | undefined {
  const pieces = parts.map(part => part.kind === 'text' ? part.text : part.kind === 'math' ? plainArithmetic(part.latex) : undefined);
  return pieces.includes(undefined) ? undefined : pieces.join('');
}
