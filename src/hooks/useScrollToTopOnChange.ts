import { useEffect, useRef } from "react";

/**
 * Brings the reader to the top of the content whenever the section changes, so opening a feature from the menu,
 * a shortcut button or a link lands on that feature instead of wherever the previous page was scrolled to.
 * Attach the returned ref to the scrolling `<main>`. The window is reset as well, because on phones the page
 * itself (not the panel) is what scrolls.
 */
export function useScrollToTopOnChange<T extends HTMLElement = HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; } // opening the dashboard needs no jump
    ref.current?.scrollTo({ top: 0, left: 0 });
    window.scrollTo({ top: 0, left: 0 });
  }, [key]);
  return ref;
}
