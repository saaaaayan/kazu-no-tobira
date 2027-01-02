import { useEffect, useLayoutEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useFixedScreen } from './ScreenSizeFrame';
import { fixedScreen } from '../domain/screenSize';

// Never smaller than this: the numbers inside a diagram must stay readable.
const SMALLEST = 0.7;

// Two pictures of one question (a clock and a graph) do not touch (owner, 2027-01-02).
const styles = StyleSheet.create({ apart: { gap: 12 } });

// Shrinks a question's picture just enough for the question to fit one phone screen.
// Whatever is marked "question-optional-tool" may stay below the fold.
// wholeWindow: the check screen puts its own buttons around the question, so the picture is
// sized as if the question had the whole window, the way a child sees it.
// Shrinking a picture must not shrink its words past reading (e1.n42:014): what would show smaller
// than this is written larger inside the same picture. Readings over words stay as they are.
const LEAST_WORDS = 9.2;
function keepReadable(picture: HTMLElement, scale: number) {
  picture.querySelectorAll<HTMLElement | SVGElement>('*').forEach(node => {
    if (node.closest('rt') || ![...node.childNodes].some(child => child.nodeType === 3 && child.textContent?.trim())) return;
    const own = node.getAttribute('data-own-size');
    if (own !== null) node.style.fontSize = own;
    const drawing = node.closest('svg');
    const view = drawing?.viewBox.baseVal;
    const box = drawing?.getBoundingClientRect();
    // A drawing is already scaled by its own width; its box on screen includes the shrinking.
    const shown = view?.width && box ? Math.min(box.width / view.width, box.height / view.height) : scale;
    const size = parseFloat(getComputedStyle(node).fontSize);
    if (!shown || size * shown >= LEAST_WORDS) return;
    node.setAttribute('data-own-size', node.style.fontSize);
    node.style.fontSize = LEAST_WORDS / shown + 'px';
  });
}

// Words in a picture or on a button break at spaces and marks, not inside a word (owner, 2027-01-01).
export const wholeWords={wordBreak:'keep-all',overflowWrap:'anywhere'} as object;

export default function FitBox({ active, wholeWindow = false, when, smallest = SMALLEST, children }: { smallest?: number; active: boolean; wholeWindow?: boolean; when?: string; children: ReactNode }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const fixed = useFixedScreen();
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || active) return;
    const element = box.current as unknown as HTMLElement | null;
    if (!element) return;
    element.style.zoom = '';
    element.style.width = '';
    element.style.alignSelf = '';
    element.querySelectorAll<HTMLElement | SVGElement>('[data-own-size]').forEach(node => {
      node.style.fontSize = node.getAttribute('data-own-size') ?? '';
      node.removeAttribute('data-own-size');
    });
  }, [active]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = box.current as unknown as HTMLElement | null;
    const reset = () => {
      if (!element) return;
      element.style.zoom = '';
      element.style.width = '';
      element.style.alignSelf = '';
      element.querySelectorAll<HTMLElement | SVGElement>('[data-own-size]').forEach(node => {
        node.style.fontSize = node.getAttribute('data-own-size') ?? '';
        node.removeAttribute('data-own-size');
      });
    };
    if (!active || typeof ResizeObserver === 'undefined') { reset(); return; }
    let scroller = element?.parentElement ?? null;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!element || !scroller) return;
    const view = scroller;
    const fit = () => {
      let scale = 1;
      element.style.zoom = '1';
      element.style.width = '';
      element.style.alignSelf = '';
      keepReadable(element, 1);
      // A few passes: a picture does not always shrink exactly in proportion.
      for (let pass = 0; pass < 4; pass++) {
        const memo = view.querySelector<HTMLElement>('[data-testid="question-optional-tool"]');
        const optional = memo?.offsetHeight ?? 0;
        // On a phone the memo is the last thing and may stay below the fold (owner): only what is
        // above it has to fit. The room under it must not make the picture smaller.
        const above = memo && (fixed ? Math.min(window.innerWidth, fixedScreen.width) : window.innerWidth) < 600
          ? memo.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop : undefined;
        const around = wholeWindow ? Math.max(0, window.innerHeight - (view.parentElement?.clientHeight ?? window.innerHeight)) : 0;
        const excess = (above ?? view.scrollHeight - optional) - view.clientHeight - around;
        const height = element.getBoundingClientRect().height;
        if (excess <= 0 || !height) return;
        scale = Math.max(smallest, scale * (height - excess) / height);
        element.style.zoom = String(scale);
        // The width inside stays what it was. Zoom alone would widen it, and a picture that sizes
        // itself by its width (絵グラフ) then lays itself out again, is fitted again, and shakes
        // without end (owner, 2027-01-01, e1.n15:014). A drawing also only shrinks with its width.
        element.style.width = scale * 100 + '%';
        element.style.alignSelf = 'center';
        keepReadable(element, scale);
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    observer.observe(view);
    const later = setTimeout(fit, 250);
    return () => { observer.disconnect(); clearTimeout(later); reset(); };
  }, [active, wholeWindow, when, smallest, fixed]);
  return <View ref={box} testID="question-figure" style={[styles.apart,wholeWords]}>{children}</View>;
}
