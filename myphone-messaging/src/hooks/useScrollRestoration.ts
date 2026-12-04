import { useEffect, useRef, useCallback } from 'react';

export function useScrollRestoration(
  containerRef: React.RefObject<HTMLDivElement>,
  key: string,
  dependencies: any[] = []
) {
  const restorationKey = `scroll-${key}`;
  const isRestoring = useRef(false);
  const hasRestored = useRef(false);

  const saveScrollPosition = useCallback(() => {
    const container = containerRef.current;
    if (container && !isRestoring.current) {
      sessionStorage.setItem(restorationKey, JSON.stringify({
        scrollTop: container.scrollTop,
        timestamp: Date.now(),
      }));
    }
  }, [containerRef, restorationKey]);

  const restoreScrollPosition = useCallback(() => {
    const container = containerRef.current;
    if (!container || hasRestored.current) return;

    const saved = sessionStorage.getItem(restorationKey);
    if (saved) {
      try {
        const { scrollTop, timestamp } = JSON.parse(saved);
        if (Date.now() - timestamp < 10 * 60 * 1000) {
          isRestoring.current = true;
          container.scrollTop = scrollTop;
          requestAnimationFrame(() => {
            isRestoring.current = false;
            hasRestored.current = true;
          });
        }
      } catch (e) {
        console.warn('Scroll restoration failed:', e);
      }
    }
  }, [containerRef, restorationKey]);

  useEffect(() => {
    restoreScrollPosition();
  }, [restoreScrollPosition]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      if (!isRestoring.current) {
        saveScrollPosition();
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [saveScrollPosition, containerRef]);

  useEffect(() => {
    hasRestored.current = false;
    sessionStorage.removeItem(restorationKey);
  }, dependencies);
}