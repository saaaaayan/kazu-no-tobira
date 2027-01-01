// Where a full-window screen has to start so that it sits right under the environment strip.
// The strip scrolls away with the page on some phones, so its height alone left a blank band there.
import { useEffect, useState } from 'react';

export function useStripBottom(...changes: unknown[]) {
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    const measure = () => {
      const strip = document.querySelector<HTMLElement>('[data-environment-strip]');
      setBottom(Math.max(0, Math.round(strip?.getBoundingClientRect().bottom ?? 0)));
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, changes);
  return bottom;
}
