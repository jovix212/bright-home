// Runs before first paint, in <head>, synchronously.
//
// Without this the page paints light, React hydrates, and only then swaps to
// dark — a white flash on every navigation for dark-mode users. Resolving the
// stored preference (or the OS setting on a first visit) into a concrete
// data-theme attribute up front avoids that entirely.
//
// Kept deliberately tiny and dependency-free; it is inlined into every page.
export const THEME_STORAGE_KEY = "bh-theme";

export function ThemeScript() {
  const js = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var t=localStorage.getItem(k);if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t)}catch(e){document.documentElement.setAttribute("data-theme","light")}})()`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}
