import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Page-to-page navigation: land on a #section link when there is one, otherwise at the top of the new page. */
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      // The target may render a moment after the route does (lazy pages), so look again once the page has painted.
      const target = () => document.getElementById(decodeURIComponent(hash.slice(1)));
      const now = target();
      if (now) { now.scrollIntoView(); return; }
      const id = window.setTimeout(() => (target()?.scrollIntoView() ?? window.scrollTo({ top: 0, left: 0 })), 150);
      return () => window.clearTimeout(id);
    }
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname, hash]);
  return null;
};

export default ScrollToTop;
