/** Simple whole-number arithmetic is shown in the app's own font, like the
 * sentence around it. Fractions, roots, letters and signed numbers keep the
 * mathematical typesetting. Presentation only: answers never depend on this.
 * Returns undefined when the formula needs typesetting.
 */
export function plainArithmetic(source: string, afterOperand = false): string | undefined {
  // Lengths and amounts (6cm, 3L 2dL) are written in the same font as the sentence too.
  // Lists (7cm・5cm), arrows, clock times and names (ベンチ A) are words, not mathematics: set in the
  // sentence's font too (owner, 2027-01-01). Variables (x, y) and fractions stay typeset.
  const text = source.replaceAll('\\times', '×').replaceAll('\\div', '÷')
    .replace(/\\cdot ?/g, '・').replace(/\\to ?/g, '→').replace(/\\ldots ?/g, '…').replace(/\\mathrm\{(mm|cm|m|km|mL|dL|L|g|kg)\}/g, '$1').trim();
  if (!/^(?:mm|cm|km|mL|dL|kg|OK|[A-Z0-9mg +＋\-−=＝×÷？?・→…:()])+$/.test(text) || !/[0-9A-Z]|cm|mm|dL|mL|^[mg]$/.test(text)) return undefined;
  // A minus written against a number at the start is a negative number. 「− 5 ＋ 9」 and 「−18＝32」 go on
  // from the words before them.
  const signed = afterOperand || /[=＝]/.test(text) ? /[=＝+＋×÷\-−]\s*[\-−]/ : /[=＝+＋×÷\-−]\s*[\-−]|^[\-−](?=\d)/;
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

/** Whether a formula follows an empty square or shape, ignoring the spaces between them. */
export function followsSquare(parts: readonly { kind: string; text: string }[], index: number): boolean {
  return isFigure(parts.slice(0, index).reverse().find(part => part.kind !== 'text' || part.text.trim())?.kind);
}

/** The whole line as one string when nothing in it needs its own box (an empty
 * square or a typeset formula), so that prose and arithmetic wrap together.
 */
export function plainLine(parts: readonly ({ kind: 'text' | 'square' | 'shape'; text: string } | { kind: 'math'; text: string; latex: string })[]): string | undefined {
  const pieces = parts.map(part => part.kind === 'text' ? part.text : part.kind === 'math' ? plainArithmetic(part.latex) : undefined);
  return pieces.includes(undefined) ? undefined : pieces.join('');
}
