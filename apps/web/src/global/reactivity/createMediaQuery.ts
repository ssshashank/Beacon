import { createSignal, onCleanup } from "solid-js";

/** Reactive wrapper around `window.matchMedia` for viewport breakpoint checks. */
export function createMediaQuery(query: string, initialValue = true) {
  const hasMatchMedia =
    typeof window !== "undefined" && typeof window.matchMedia === "function";

  const mql = hasMatchMedia ? window.matchMedia(query) : null;
  const [matches, setMatches] = createSignal(mql ? mql.matches : initialValue);

  if (mql) {
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    mql.addEventListener("change", onChange);
    onCleanup(() => mql.removeEventListener("change", onChange));
  }

  return matches;
}
