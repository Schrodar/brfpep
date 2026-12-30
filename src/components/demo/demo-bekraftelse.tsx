"use client";

import { useEffect } from "react";
import { DEMO_BEKRAFTA_COOKIE } from "@/lib/demo";

/** Hur länge sidan behöver vara synlig utan interaktion innan besöket bekräftas. */
const SYNLIG_MS = 2500;
/** Minsta tid efter laddning innan scroll/klick räknas som mänsklig interaktion. */
const INTERAKTION_EFTER_MS = 400;

let skickad = false;

function harBekraftaFlagga(): boolean {
  return document.cookie.split("; ").some((rad) => rad === `${DEMO_BEKRAFTA_COOKIE}=1`);
}

function rensaBekraftaFlagga(): void {
  document.cookie = `${DEMO_BEKRAFTA_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/**
 * Bekräftar tyst att en riktig webbläsare har laddat och visat demon efter att en
 * personlig demolänk öppnades. Körs bara när /api/demo-lank satte demo_bekrafta=1
 * (aldrig för prov=1 eller vanliga besökare) och högst en gång per länk-öppning.
 */
export function DemoBekraftelse() {
  useEffect(() => {
    if (skickad || typeof document === "undefined" || !harBekraftaFlagga()) return;
    if (typeof navigator !== "undefined" && navigator.webdriver) return;

    const start = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const avbrytTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const rensaLyssnare = () => {
      avbrytTimer();
      document.removeEventListener("visibilitychange", vidSynlighet);
      window.removeEventListener("pointerdown", vidInteraktion);
      window.removeEventListener("keydown", vidInteraktion);
      window.removeEventListener("touchstart", vidInteraktion);
      window.removeEventListener("wheel", vidInteraktion);
      window.removeEventListener("scroll", vidInteraktion);
    };

    const bekrafta = () => {
      if (skickad) return;
      skickad = true;
      rensaLyssnare();
      rensaBekraftaFlagga();
      fetch("/api/demo-bekrafta", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => {});
    };

    const startaTimerOmSynlig = () => {
      avbrytTimer();
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") bekrafta();
      }, SYNLIG_MS);
    };

    const vidSynlighet = () => {
      startaTimerOmSynlig();
    };

    const vidInteraktion = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - start < INTERAKTION_EFTER_MS) return;
      bekrafta();
    };

    document.addEventListener("visibilitychange", vidSynlighet);
    window.addEventListener("pointerdown", vidInteraktion, { passive: true });
    window.addEventListener("keydown", vidInteraktion, { passive: true });
    window.addEventListener("touchstart", vidInteraktion, { passive: true });
    window.addEventListener("wheel", vidInteraktion, { passive: true });
    window.addEventListener("scroll", vidInteraktion, { passive: true });
    startaTimerOmSynlig();

    return rensaLyssnare;
  }, []);

  return null;
}
