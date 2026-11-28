"use client";
import { useEffect, useState } from "react";

type Mode = "system" | "light" | "dark";

export function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("system");
  useEffect(() => {
    try {
      const t = localStorage.getItem("theme");
      if (t === "light" || t === "dark") setMode(t);
    } catch {}
  }, []);
  const cycle = () => {
    const next: Mode = mode === "system" ? "dark" : mode === "dark" ? "light" : "system";
    setMode(next);
    try {
      if (next === "system") {
        localStorage.removeItem("theme");
        delete document.documentElement.dataset.theme;
      } else {
        localStorage.setItem("theme", next);
        document.documentElement.dataset.theme = next;
      }
    } catch {}
  };
  const label = mode === "system" ? "Auto" : mode === "dark" ? "Dark" : "Light";
  return (
    <button
      onClick={cycle}
      className="rounded-md border border-line px-2.5 py-1.5 text-sm text-muted hover:text-text"
      title="Theme: auto / dark / light"
    >
      {label}
    </button>
  );
}
