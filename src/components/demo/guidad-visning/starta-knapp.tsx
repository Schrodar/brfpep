"use client";

import { cn } from "@/lib/utils";
import { nyckelFor, procentKlart, useFramsteg } from "./framsteg";
import { kapitel } from "./kapitel";
import { knapp } from "./ui";

/** Händelsen som startar visningen utifrån. GuidadVisning lyssnar på den. */
export const STARTA_HANDELSE = "guidad-visning:starta";
/** Händelsen som öppnar Boka en visning (kontaktformuläret) utifrån, t.ex. från demorutan. */
export const BOKA_HANDELSE = "guidad-visning:boka";
/**
 * Visningens notis ("Visningen är pausad …"), som `detail` – null när den försvinner.
 * Demorutan visar den, eftersom visningens egen knapp, där notisen annars står, är gömd
 * medan rutan finns.
 */
export const NOTIS_HANDELSE = "guidad-visning:notis";

/**
 * Knappen som startar den guidade visningen – eller fortsätter där besökaren
 * var. Används i demokortet, som bara har knappen i demoläget – där är alla
 * kapitel med (se kapitelFor). Etiketten följer det sparade framsteget; `kort` ger
 * kortare etiketter, så att knappen ryms bredvid Boka en visning i demorutan.
 */
export function StartaVisningKnapp({
  forening,
  className,
  variant = "primar",
  kort = false,
}: {
  forening: string | null;
  className?: string;
  variant?: "primar" | "sekundar";
  kort?: boolean;
}) {
  const framsteg = useFramsteg(nyckelFor(forening), kapitel);
  if (!framsteg) return null;

  const procent = procentKlart(framsteg, kapitel);
  const klar = framsteg.lage === "klar";
  const fortsatt = !klar && (framsteg.lage === "pausad" || procent > 0);
  const etikett = kort
    ? klar
      ? "Visningen"
      : fortsatt
        ? "Fortsätt"
        : "Guidad visning"
    : klar
      ? "Se visningen igen"
      : fortsatt
        ? "Fortsätt visningen"
        : "Starta guidad visning";

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(STARTA_HANDELSE))}
      className={cn(knapp[variant], "pl-4", className)}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M7 4.5v15l12.5-7.5z" />
      </svg>
      {etikett}
      {fortsatt && procent > 0 ? (
        <span className={cn("font-medium tabular-nums", variant === "primar" ? "text-white/75" : "text-muted")}>
          {procent} %
        </span>
      ) : null}
    </button>
  );
}
