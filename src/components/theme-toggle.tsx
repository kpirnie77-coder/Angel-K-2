"use client";

import { useEffect, useState } from "react";

/** Light is the default. Choice persists in localStorage; an inline script in <head> applies it before paint. */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  if (dark === null) return <span className="inline-block min-h-11 w-28" aria-hidden="true" />;
  return (
    <button
      type="button"
      aria-pressed={dark}
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        localStorage.setItem("theme", next ? "dark" : "light");
        setDark(next);
      }}
      className="inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-input-border px-3 text-sm font-semibold"
    >
      <span aria-hidden="true">{dark ? "☾" : "☀"}</span>
      Dark theme
    </button>
  );
}

export const themeInitScript = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;
