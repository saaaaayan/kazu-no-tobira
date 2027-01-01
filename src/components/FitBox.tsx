import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

// Never smaller than this: the numbers inside a diagram must stay readable.
const SMALLEST = 0.7;

// Shrinks a question's picture just enough for the question to fit one phone screen.
// Whatever is marked "question-optional-tool" may stay below the fold.
// wholeWindow: the check screen puts its own buttons around the question, so the picture is
// sized as if the question had the whole window, the way a child sees it.
// Words in a picture or on a button break at spaces and marks, not inside a word (owner, 2027-01-01).
export const wholeWords={wordBreak:'keep-all',overflowWrap:'anywhere'} as object;

export default function FitBox({ active, wholeWindow = false, when, smallest = SMALLEST, children }: { smallest?: number; active: boolean; wholeWindow?: boolean; when?: string; children: ReactNode }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!active || Platform.OS !== 'web' || typeof ResizeObserver === 'undefined') return;
    const element = box.current as unknown as HTMLElement | null;
    let scroller = element?.parentElement ?? null;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!element || !scroller) return;
    const view = scroller;
    const fit = () => {
      let scale = 1;
      element.style.zoom = '1';
      element.style.width = '';
      element.style.alignSelf = '';
      // Two passes: a picture does not always shrink exactly in proportion.
      for (let pass = 0; pass < 2; pass++) {
        const optional = view.querySelector<HTMLElement>('[data-testid="question-optional-tool"]')?.offsetHeight ?? 0;
        const around = wholeWindow ? Math.max(0, window.innerHeight - (view.parentElement?.clientHeight ?? window.innerHeight)) : 0;
        const excess = view.scrollHeight - optional - view.clientHeight - around;
        const height = element.getBoundingClientRect().height;
        if (excess <= 0 || !height) return;
        scale = Math.max(smallest, scale * (height - excess) / height);
        element.style.zoom = String(scale);
        // The width inside stays what it was. Zoom alone would widen it, and a picture that sizes
        // itself by its width (絵グラフ) then lays itself out again, is fitted again, and shakes
        // without end (owner, 2027-01-01, e1.n15:014). A drawing also only shrinks with its width.
        element.style.width = scale * 100 + '%';
        element.style.alignSelf = 'center';
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    observer.observe(view);
    const later = setTimeout(fit, 250);
    return () => { observer.disconnect(); clearTimeout(later); };
  }, [active, wholeWindow, when, smallest]);
  return <View ref={box} testID="question-figure" style={wholeWords}>{children}</View>;
}
