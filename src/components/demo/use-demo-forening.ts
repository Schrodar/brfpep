"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  DEMO_COOKIE,
  DEMO_FAKTA_COOKIE,
  DEMO_MAX_LANGD,
  DEMO_PRIS_COOKIE,
  prisetGaller,
  tolkaFakta,
  tolkaPris,
  type DemoFakta,
  type DemoPris,
} from "@/lib/demo";

/**
 * Föreningens namn från demolänken (cookien som proxyn sätter), eller null.
 *
 * Sidorna är statiska, så namnet läses i webbläsaren. På servern och under
 * hydreringen är värdet null; React byter sedan till cookiens värde utan
 * varning om att innehållet skiljer sig.
 */
export function useDemoForening(): string | null {
  return useSyncExternalStore(ingenPrenumeration, lasNamn, () => null);
}

/**
 * Föreningens adress och organisationsnummer från demolänken (se DemoFakta i src/lib/demo.ts),
 * eller null. Som namnet: null på servern och under hydreringen.
 */
export function useDemoFakta(): DemoFakta | null {
  // Cookiens text är stabil mellan anropen; objektet byggs bara när texten ändras.
  const json = useSyncExternalStore(ingenPrenumeration, lasFakta, () => null);
  return useMemo(() => tolkaFakta(json), [json]);
}

/**
 * Priset från demolänken (se DemoPris i src/lib/demo.ts) så länge det gäller, annars null – då
 * visar rundturen demons eget pris. Som namnet: null på servern och under hydreringen.
 */
export function useDemoPris(): DemoPris | null {
  const json = useSyncExternalStore(ingenPrenumeration, lasPris, () => null);
  return useMemo(() => {
    const pris = tolkaPris(json);
    return pris && prisetGaller(pris) ? pris : null;
  }, [json]);
}

const ingenPrenumeration = () => () => {};

function lasCookie(namn: string): string | null {
  const rad = document.cookie.split("; ").find((c) => c.startsWith(`${namn}=`));
  if (!rad) return null;
  try {
    return decodeURIComponent(rad.slice(namn.length + 1)) || null;
  } catch {
    return null;
  }
}

function lasNamn(): string | null {
  return lasCookie(DEMO_COOKIE)?.slice(0, DEMO_MAX_LANGD) || null;
}

function lasFakta(): string | null {
  return lasCookie(DEMO_FAKTA_COOKIE);
}

function lasPris(): string | null {
  return lasCookie(DEMO_PRIS_COOKIE);
}
