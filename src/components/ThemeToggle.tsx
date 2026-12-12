"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { THEME_STORAGE_KEY, type Theme } from "@/lib/theme";

// Read the current theme from the <html> element's "dark" class,
// and re-read it whenever that class changes.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const getTheme = (): Theme =>
  document.documentElement.classList.contains("dark") ? "dark" : "light";
const getServerTheme = (): Theme | null => null;

// The saved choice, or the phone's setting if nothing is saved.
function preferredTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private browsing can block storage; the switch still works for this visit.
  }
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

/** Sun = light theme, moon = dark theme. The active one is highlighted. */
export default function ThemeToggle({
  label,
  lightLabel,
  darkLabel,
}: {
  label: string;
  lightLabel: string;
  darkLabel: string;
}) {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);
  const pathname = usePathname();

  // Switching language swaps the whole page, which can drop the "dark" class.
  // Put it back after every page change.
  useEffect(() => {
    document.documentElement.classList.toggle("dark", preferredTheme() === "dark");
  }, [pathname]);

  const options: { value: Theme; text: string; icon: React.ReactNode }[] = [
    { value: "light", text: lightLabel, icon: <SunIcon /> },
    { value: "dark", text: darkLabel, icon: <MoonIcon /> },
  ];

  return (
    <div role="group" aria-label={label} className="flex rounded-full border border-line bg-surface p-0.5">
      {options.map(({ value, text, icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-pressed={active}
            aria-label={text}
            title={text}
            className={
              "grid h-8 w-8 place-items-center rounded-full transition-colors " +
              (active ? "bg-brand text-white" : "text-muted hover:text-ink")
            }
          >
            {icon}
          </button>
        );
      })}
    </div>
  );
}
