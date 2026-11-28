"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

function subscribe(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
// Snapshot is the current second, so React re-renders once per tick.
const getSnapshot = () => Math.floor(Date.now() / 1000);
const getServerSnapshot = () => null;

function fmt(totalSeconds: number) {
  const d = Math.floor(totalSeconds / 86400);
  const h = Math.floor((totalSeconds % 86400) / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${h}h ${pad(m)}m` : `${h}h ${pad(m)}m ${pad(s)}s`;
}

/**
 * Live countdown to `target` (ISO string). Shows `fallback` until hydrated,
 * then `doneLabel` once the time has passed (and refreshes the page once).
 */
export function Countdown({
  target,
  fallback,
  doneLabel = "Closed",
  refreshOnDone = true,
}: {
  target: string;
  fallback?: string;
  doneLabel?: string;
  refreshOnDone?: boolean;
}) {
  const nowSec = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const router = useRouter();
  const refreshed = useRef(false);
  const targetSec = Math.floor(new Date(target).getTime() / 1000);
  const left = nowSec === null ? null : targetSec - nowSec;

  useEffect(() => {
    if (refreshOnDone && left !== null && left <= 0 && !refreshed.current) {
      refreshed.current = true;
      router.refresh();
    }
  }, [left, refreshOnDone, router]);

  return (
    <span className="tabular" role="timer" aria-live="off">
      {left === null ? (fallback ?? "…") : left <= 0 ? doneLabel : fmt(left)}
    </span>
  );
}
