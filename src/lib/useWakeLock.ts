"use client";

import { useEffect } from "react";

type Lock = { release(): Promise<void> };

/** Mantém a tela acesa enquanto "active" for verdadeiro. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: Lock | null = null;
    let over = false;
    const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<Lock> } };
    const acquire = () =>
      nav.wakeLock
        ?.request("screen")
        .then((l) => {
          if (over) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    acquire();
    // O aparelho solta a trava quando a página sai da frente: pede de novo ao voltar.
    const onVisible = () => document.visibilityState === "visible" && acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
