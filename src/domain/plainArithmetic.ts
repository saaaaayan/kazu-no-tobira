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
