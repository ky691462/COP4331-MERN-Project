import { useEffect, useState } from 'react';

// True while the browser window matches a CSS media query, e.g. '(max-width: 600px)'.
// Updates live when the window is resized or a phone is rotated.
export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

// Phone-sized screens get the slim top bar and the pinned action button.
export const PHONE = '(max-width: 600px)';
