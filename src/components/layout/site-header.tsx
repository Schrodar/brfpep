// NAVIGERING: src/components/layout/site-header.tsx

"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { TransitionLink } from "@/components/page-transition/TransitionLink";
import { NavDrawer } from "@/components/layout/nav-drawer";
import { AdminButton, AuthButton } from "@/components/layout/auth-button";
import { AssociationLogo } from "@/components/association";
import { useDemoFakta, useDemoForening } from "@/components/demo/use-demo-forening";
import { siteConfig } from "@/config/siteConfig";
import { signaleraHeronKlar } from "@/lib/hero-laddning";
import type { AssociationProfile } from "@/lib/types";
import { useCurrentMember } from "@/lib/use-current-member";
import { cn, shortNameOf } from "@/lib/utils";

interface SiteHeaderProps {
  association: AssociationProfile;
  heroTitle: string;
  heroSubtitle: string;
  /** DEMO_MODE: "Logga in" öppnar adminpanelens visningsläge. */
  demo?: boolean;
}

export function SiteHeader({
  association,
  heroTitle,
  heroSubtitle,
  demo = false,
}: SiteHeaderProps) {
  const pathname = usePathname();
  // Sidorna är statiska, så inloggningen läses här i webbläsaren.
  const { signedIn, member } = useCurrentMember();
  const isHome = pathname === "/";
  // Samma villkor som requireAdmin(): roll admin och godkänt konto.
  const isAdmin =
    signedIn === true &&
    member?.role === "admin" &&
    member.status === "approved";
  // Demoläget (src/lib/demo.ts): öppnad via en personlig demolänk visas föreningens eget
  // namn och ort från länken, och demoföreningens beskrivning byts mot en neutral text.
  // Demoföreningens texter märks med data-demo-standard, så att den som har en personlig
  // länk inte ser dem medan sidan laddas (se demoSkript).
  const demoNamn = useDemoForening();
  const fakta = useDemoFakta();
  const standard = demoNamn ? undefined : "";
  const shortName = demoNamn ?? shortNameOf(association);
  const title = demoNamn ? `Välkommen till ${demoNamn}` : heroTitle;
  const subtitle = demoNamn
    ? "Så här kan er förenings hemsida se ut – med nyheter, dokument och felanmälan samlat på ett ställe."
    : heroSubtitle;
  const city = demoNamn ? (fakta?.ort ?? null) : association.city;
  const { hero } = siteConfig;

  if (!isHome) {
    return (
      <header className="relative z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-24 sm:px-6">
          <TransitionLink href="/" className="flex items-center gap-3">
            <AssociationLogo size={38} priority alt="" />
            <span data-demo-standard={standard} className="font-display text-lg font-normal tracking-tight text-ink sm:text-xl">
              {shortName}
            </span>
          </TransitionLink>

          <div className="flex items-center gap-2">
            {isAdmin ? <AdminButton variant="default" /> : null}
            <AuthButton signedIn={signedIn} variant="default" demo={demo} />
            {/* NavDrawer visar en platshållare här. Själva knappen portaleras till body. */}
            <NavDrawer member={member} association={association} variant="default" />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="relative isolate flex min-h-svh overflow-hidden bg-brand-800 text-white">
      {/* Bakgrund (helskärm), vald i siteConfig.hero: film före bild. brand-800
          på headern syns tills den laddat – och hela tiden när ingen är vald. */}
      {/* Bakgrundsfilmen är bara dekor: utan Bild-i-bild och utan träffyta. Annars
          lägger Firefox sin Bild-i-bild-knapp vid filmens högra kant, och den fångar
          klick även genom element ovanpå – som demobanderollens stängknapp. */}
      {hero.video ? (
        <video
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          disablePictureInPicture
          disableRemotePlayback
          src={hero.video}
          poster={hero.image}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
      ) : hero.carousel && hero.carousel.length > 1 ? (
        <HeroCarousel images={hero.carousel} />
      ) : hero.image ? (
        <HeroImage src={hero.image} />
      ) : null}
      {/* Toning för läsbarhet i föreningens färg (.hero-scrim i globals.css). */}
      <div aria-hidden="true" className="hero-scrim absolute inset-0" />

      {/* Övre navigeringsrad ovanpå heron. Inte sticky. */}
      <div className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-24 sm:px-6">
          <TransitionLink href="/" className="flex items-center gap-2.5">
            <AssociationLogo size={40} priority light alt="" />
            <span data-demo-standard={standard} className="font-display text-lg font-medium text-white sm:text-xl">
              {shortName}
            </span>
          </TransitionLink>

          <div className="flex items-center gap-2">
            {isAdmin ? <AdminButton variant="hero" /> : null}
            <AuthButton signedIn={signedIn} variant="hero" demo={demo} />
            {/* NavDrawer visar en platshållare här. Själva knappen portaleras till body. */}
            <NavDrawer member={member} association={association} variant="hero" />
          </div>
        </div>
      </div>

      {/* Hero-innehåll. Headern tar hela skärmens höjd. */}
      <div data-hero-innehall="" className="relative z-10 mx-auto flex min-h-svh w-full max-w-6xl items-end px-4 pb-16 pt-32 sm:px-6 sm:pb-24 sm:pt-40 lg:pb-28">
        <div className="max-w-3xl">
          {city ? (
            <p
              data-demo-standard={standard}
              className="hero-fade font-body text-sm font-semibold uppercase tracking-[0.2em] text-white/70"
              style={{ animationDelay: "1.5s" }}
            >
              {city}
            </p>
          ) : null}

          <h1
            data-demo-standard={standard}
            className="hero-fade mt-4 max-w-[15ch] font-display text-4xl font-medium leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl"
            style={{ animationDelay: "1.65s" }}
          >
            {title}
          </h1>

          {subtitle ? (
            <p
              data-demo-standard={standard}
              className="hero-fade mt-6 max-w-2xl font-body text-base leading-relaxed text-white/80 sm:text-xl"
              style={{ animationDelay: "1.85s" }}
            >
              {subtitle}
            </p>
          ) : null}

          <div
            className="hero-fade mt-9 flex flex-wrap gap-3"
            style={{ animationDelay: "2s" }}
          >
            <TransitionLink
              href="/nyheter"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 py-3 font-body text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-white"
            >
              Senaste nytt
            </TransitionLink>

            <TransitionLink
              href="/felanmalan"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/40 bg-white/10 px-5 py-3 font-body text-sm font-semibold text-white transition-colors duration-300 hover:bg-white/20 focus-visible:outline-white"
            >
              Gör en felanmälan
            </TransitionLink>
          </div>
        </div>
      </div>

      {/* data-hero-pil: demon gömmer pilen där demorutan eller visningens knapp annars
          täcker den (globals.css). */}
      <a
        href="#start-content"
        aria-label="Fortsätt till sidans innehåll"
        data-hero-pil=""
        className={cn(
          "absolute bottom-5 left-1/2 z-20 -translate-x-1/2",
          "inline-flex h-11 w-11 items-center justify-center rounded-full",
          "border border-white/30 bg-black/15 text-white/80",
          "transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white",
        )}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </a>
    </header>
  );
}

/**
 * Bakgrundsbilden i heron. Ligger helt still: ingen zoom och ingen toning.
 */
function HeroImage({ src }: { src: string }) {
  return (
    <div aria-hidden="true" className="absolute inset-0">
      <Image src={src} alt="" fill priority sizes="100vw" className="object-cover" />
    </div>
  );
}

/** Hur länge varje bild i karusellen visas, och hur lång övertoningen är. */
const KARUSELL_VISNING_MS = 7000;
const KARUSELL_TONING_MS = 1200;

/**
 * Bildkarusell i heron. Ingen zoom och ingen glidning: bilderna byts med en
 * mjuk övertoning, där den nya tonar fram ovanpå den gamla.
 *
 * Laddningen hålls lätt: bara första bilden finns i sidan från början
 * (priority, laddas först). Nästa bild läggs till först när sidan har laddat
 * klart och den visade bilden är på plats, och bara en bild i taget, strax
 * innan den behövs. Bytet sker först när nästa bild faktiskt har laddat.
 * Med prefers-reduced-motion står första bilden still och inga fler laddas.
 */
function HeroCarousel({ images }: { images: string[] }) {
  const antal = images.length;
  const [aktiv, setAktiv] = useState(0);
  const [forra, setForra] = useState<number | null>(null);
  const [laddade, setLaddade] = useState<ReadonlySet<number>>(() => new Set());
  const [rullar, setRullar] = useState(false);

  const markeraLaddad = useCallback((index: number) => {
    setLaddade((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
  }, []);

  // Rotera först när sidan har laddat klart, och aldrig vid reducerad rörelse.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = () => setRullar(true);
    if (document.readyState === "complete") {
      const t = window.setTimeout(start, 0);
      return () => window.clearTimeout(t);
    }
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);

  // Bilder i sidan: de som laddat plus en till – men bara bilden efter den som
  // visas, inte längre fram. Efter ett varv är alla kvar och inget laddas om.
  const monterade = rullar
    ? Math.min(antal, laddade.size + 1, Math.max(aktiv + 2, laddade.size))
    : 1;

  // Säg till resten av sidan när heron inte ska ladda fler bilder: alla har
  // laddat, eller (reducerad rörelse) startbilden står still och laddat.
  useEffect(() => {
    const reducerad = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (laddade.size === antal || (reducerad && laddade.has(0))) signaleraHeronKlar();
  }, [laddade, antal]);

  // Byt när visningstiden gått och nästa bild har laddat.
  useEffect(() => {
    if (!rullar) return;
    const nasta = (aktiv + 1) % antal;
    if (!laddade.has(nasta)) return;
    const t = window.setTimeout(() => {
      setForra(aktiv);
      setAktiv(nasta);
    }, KARUSELL_VISNING_MS);
    return () => window.clearTimeout(t);
  }, [rullar, aktiv, laddade, antal]);

  return (
    <div aria-hidden="true" className="absolute inset-0 isolate">
      {images.slice(0, monterade).map((src, i) => (
        <div
          key={src}
          className={cn(
            "absolute inset-0 transition-opacity ease-in-out motion-reduce:transition-none",
            i === aktiv ? "z-[2] opacity-100" : i === forra ? "z-[1] opacity-100" : "z-0 opacity-0",
          )}
          style={{ transitionDuration: `${KARUSELL_TONING_MS}ms` }}
        >
          <Image
            ref={(img) => {
              // Första bilden kan ha laddat innan React tog över sidan.
              if (img?.complete && img.naturalWidth > 0) markeraLaddad(i);
            }}
            src={src}
            alt=""
            fill
            sizes="100vw"
            className="object-cover"
            {...(i === 0 ? { priority: true } : { loading: "eager" as const, fetchPriority: "low" as const })}
            onLoad={() => markeraLaddad(i)}
          />
        </div>
      ))}
    </div>
  );
}
