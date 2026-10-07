"use client";

import { useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "./ThemeScript";

type Theme = "light" | "dark";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * Day / night switch.
 *
 * The active theme is owned by the `data-theme` attribute on <html>, which
 * ThemeScript sets before first paint. This component reads that attribute on
 * mount rather than holding its own initial guess — guessing here would produce
 * a toggle whose icon disagrees with the page it is sitting on.
 */
export function ThemeToggle({ expanded }: { expanded: boolean }) {
  const theme = useSyncExternalStore<Theme | null>(
    subscribe,
    () => document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
    () => null,
  );

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private browsing with storage blocked — the theme still applies for
      // this page load, it just won't be remembered.
    }
  }

  // Render nothing until mounted: the server has no way to know the visitor's
  // stored theme, so committing to an icon here would guarantee a mismatch.
  const isDark = theme === "dark";
  const label = theme === null ? "Toggle theme" : isDark ? "Switch to day mode" : "Switch to night mode";

  return (
    <button
      onClick={toggle}
      title={label}
      aria-label={label}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        height: 32,
        padding: "0 10px",
        borderRadius: 8,
        border: "none",
        background: "transparent",
        color: "var(--muted)",
        cursor: "pointer",
        fontSize: 13,
        fontWeight: 500,
        fontFamily: "inherit",
      }}
    >
      <span style={{ flexShrink: 0, display: "flex", width: 16, height: 16 }}>
        {theme === null ? null : isDark ? <SunIcon /> : <MoonIcon />}
      </span>
      <span
        style={{
          opacity: expanded ? 1 : 0,
          transition: "opacity 0.15s ease",
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {isDark ? "Day mode" : "Night mode"}
      </span>
    </button>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
    </svg>
  );
}
