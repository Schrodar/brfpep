"use client";

import { useSyncExternalStore } from "react";

/**
 * Signal från heron till resten av startsidan: "herons bilder har laddat klart".
 * Bildkarusellen sätter den när sista bilden laddat (eller, vid reducerad
 * rörelse, när startbilden laddat). Bilder längre ner på sidan väntar på den,
 * så att de inte konkurrerar med heron om bandbredden.
 *
 * Sätts den aldrig – en sida utan karusell – laddar bilderna ändå när de
 * närmar sig skärmen (se ListingCover).
 */
let klar = false;
const lyssnare = new Set<() => void>();

export function signaleraHeronKlar(): void {
  if (klar) return;
  klar = true;
  lyssnare.forEach((l) => l());
}

function prenumerera(l: () => void): () => void {
  lyssnare.add(l);
  return () => lyssnare.delete(l);
}

export function useHeronKlar(): boolean {
  return useSyncExternalStore(
    prenumerera,
    () => klar,
    () => false,
  );
}
