/** Simple whole-number arithmetic is shown in the app's own font, like the
 * sentence around it. Fractions, roots, letters and signed numbers keep the
 * mathematical typesetting. Presentation only: answers never depend on this.
 * Returns undefined when the formula needs typesetting.
 */
export function plainArithmetic(source: string, afterOperand = false): string | undefined {
  // Lengths and amounts (6cm, 3L 2dL) are written in the same font as the sentence too.
  const text = source.replaceAll('\\times', '×').replaceAll('\\div', '÷').replace(/\\mathrm\{(mm|cm|m|km|mL|dL|L|g|kg)\}/g, '$1').trim();
  if (!/^(?:mm|cm|km|mL|dL|kg|[0-9mLg +＋\-−=＝×÷？?])+$/.test(text) || !/[0-9]|cm|mm|dL|mL|^[mLg]$/.test(text)) return undefined;
  const signed = afterOperand ? /[=＝+＋×÷\-−]\s*[\-−]/ : /(^|[=＝+＋×÷\-−])\s*[\-−]/;
  if (signed.test(text)) return undefined;
  return text.replace(/\s*([+＋\-−=＝×÷])\s*/g, (_, sign: string) =>
    ' ' + ({ '+': '＋', '-': '−', '=': '＝' }[sign] ?? sign) + ' ').trim();
}

const isFigure = (kind?: string) => kind === 'square' || kind === 'shape';

/** A sign on its own beside a square or shape (the ＋ of ●＋▲) is ordinary text, not typesetting. */
export function signBesideFigure(parts: readonly { kind: string; text: string; latex?: string }[], index: number): string | undefined {
  const source = (parts[index].latex ?? '').replaceAll('\\times', '×').replaceAll('\\div', '÷').trim();
  if (!/^[+＋\-−=＝×÷]$/.test(source)) return undefined;
  const near = (step: number) => {
    let at = index + step;
    while (parts[at]?.kind === 'text' && !parts[at].text.trim()) at += step;
    return parts[at]?.kind;
  };
  if (!isFigure(near(-1)) && !isFigure(near(1))) return undefined;
  return { '+': '＋', '-': '−', '=': '＝' }[source] ?? source;
}

/** Whether a formula follows something it is added to or taken from — an empty square or shape, a number or
 * a closing bracket — ignoring the spaces between them. Its first sign is then not a negative number. */
export function followsSquare(parts: readonly { kind: string; text: string }[], index: number): boolean {
  const before = parts.slice(0, index).reverse().find(part => part.kind !== 'text' || part.text.trim());
  return isFigure(before?.kind) || /[0-9０-９)）][ 　]*$/.test(before?.text ?? '');
}

/** The whole line as one string when nothing in it needs its own box (an empty
 * square or a typeset formula), so that prose and arithmetic wrap together.
 */
export function plainLine(parts: readonly ({ kind: 'text' | 'square' | 'shape'; text: string } | { kind: 'math'; text: string; latex: string })[]): string | undefined {
  const pieces = parts.map((part, index) => part.kind === 'text' ? part.text
    : part.kind === 'math' ? plainArithmetic(part.latex, followsSquare(parts, index)) : undefined);
  return pieces.includes(undefined) ? undefined : pieces.join('');
}
