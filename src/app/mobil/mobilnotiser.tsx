"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { knapp } from "@/components/demo/guidad-visning/ui";
import { FormError, Input } from "@/components/ui";
import type { Meddelande } from "@/lib/mobilnotis";
import { cn } from "@/lib/utils";

type Lage = "laddar" | "hemskarm" | "saknas" | "koppla" | "klar";

const API = "/api/demo-mobil/telefon";
/** Där public/mobil-sw.js sparar notiserna. */
const SPARADE = "demobesok";
const INGET_SVAR = "Det gick inte att nå servern. Kontrollera nätet och försök igen.";

/** iPhone och iPad. En iPad säger att den är en Mac, men har pekskärm. */
function arIphone(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  return /iPhone|iPad/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1);
}

async function registrera(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/mobil-sw.js", { scope: "/mobil" });
  return navigator.serviceWorker.ready;
}

async function fraga(kropp: { prenumeration: PushSubscription; kod?: string }): Promise<{ kopplad: boolean; fel?: string }> {
  const svar = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(kropp),
  });
  return svar.json();
}

async function kollaLage(): Promise<Lage> {
  // iPhone tillåter bara notiser när sidan har öppnats från hemskärmen.
  if (arIphone() && !matchMedia("(display-mode: standalone)").matches) return "hemskarm";
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return "saknas";
  const prenumeration = await (await registrera()).pushManager.getSubscription();
  return prenumeration && (await fraga({ prenumeration })).kopplad ? "klar" : "koppla";
}

/** Slår på notiserna och kopplar mobilen med koden. Returnerar vad som gick fel, annars tomt. */
async function kopplaMobilen(nyckel: string, kod: string): Promise<string> {
  // iPhone visar bara frågan direkt efter ett tryck, så den kommer före allt annat.
  if ((await Notification.requestPermission()) !== "granted") {
    return "Sidan får inte skicka notiser. Tillåt det i mobilens inställningar och försök igen.";
  }
  const { pushManager } = await registrera();
  await (await pushManager.getSubscription())?.unsubscribe();
  const bas64 = nyckel.replace(/-/g, "+").replace(/_/g, "/");
  const prenumeration = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(atob(bas64), (tecken) => tecken.charCodeAt(0)),
  });
  return (await fraga({ prenumeration, kod })).fel ?? "";
}

async function stangAv(): Promise<void> {
  const prenumeration = await (await registrera()).pushManager.getSubscription();
  if (prenumeration) {
    await fetch(API, { method: "DELETE", body: JSON.stringify({ endpoint: prenumeration.endpoint }) });
    await prenumeration.unsubscribe();
  }
  await caches.delete(SPARADE);
}

export function Mobilnotiser({ nyckel }: { nyckel: string }) {
  const [lage, setLage] = useState<Lage>("laddar");
  const [fel, setFel] = useState("");
  const [vantar, setVantar] = useState(false);

  useEffect(() => {
    kollaLage().then(setLage, () => {
      setFel(INGET_SVAR);
      setLage("koppla");
    });
  }, []);

  async function slaPa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const kod = String(new FormData(event.currentTarget).get("kod"));
    setVantar(true);
    const nyttFel = await kopplaMobilen(nyckel, kod).catch(() => INGET_SVAR);
    setVantar(false);
    setFel(nyttFel);
    if (!nyttFel) setLage("klar");
  }

  function stang() {
    if (!confirm("Ska mobilen sluta ringa? För att slå på den igen behöver du en ny kod från appen.")) return;
    stangAv().then(
      () => setLage("koppla"),
      () => setFel(INGET_SVAR),
    );
  }

  if (lage === "laddar") return null;
  if (lage === "klar") {
    return (
      <>
        <Rubrik titel="Mobilen ringer när någon öppnar demon" />
        <Senaste />
        <HorsInte />
        <div className="mt-6 grid gap-3">
          {fel ? <Fel text={fel} /> : null}
          <button type="button" onClick={stang} className={cn(knapp.sekundar, "w-full")}>
            Stäng av på den här mobilen
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <Rubrik titel="Notiser till mobilen">Sidan är till för oss som har hand om demon.</Rubrik>
      {lage === "hemskarm" ? (
        <Ruta>
          <p className="font-semibold text-ink">På iPhone måste sidan ligga på hemskärmen:</p>
          <ol className="mt-3 grid list-decimal gap-2 pl-5 marker:font-semibold marker:text-moss">
            <li>
              Öppna sidan i Safari och tryck på Dela, fyrkanten med en pil upp. I nyare iPhone ligger den bakom
              de tre punkterna.
            </li>
            <li>Välj Lägg till på hemskärmen och sedan Lägg till.</li>
            <li>Öppna Demobesök från hemskärmen och skriv koden där.</li>
          </ol>
        </Ruta>
      ) : lage === "saknas" ? (
        <Ruta>
          {arIphone()
            ? "Notiserna kräver iOS 16.4 eller senare. Uppdatera mobilen och öppna sidan igen."
            : "Den här webbläsaren kan inte ta emot notiser. Öppna sidan i Chrome i stället."}
        </Ruta>
      ) : (
        <form onSubmit={slaPa} className="mt-8 grid gap-4">
          <div className="grid gap-2">
            <label htmlFor="kod" className="text-[15px] font-semibold text-ink">
              Koden från appen
            </label>
            <Input
              id="kod"
              name="kod"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\s*(\d\s*){6}"
              title="Sex siffror"
              maxLength={9}
              placeholder="123 456"
              className="h-16 text-center text-3xl tabular-nums tracking-[0.2em]"
            />
          </div>
          {fel ? <Fel text={fel} /> : null}
          <button type="submit" disabled={vantar} className={cn(knapp.primar, "min-h-14 w-full text-base")}>
            {vantar ? "Kopplar …" : "Slå på notiser"}
          </button>
          <p className="text-sm leading-relaxed text-muted">
            Mobilen frågar om sidan får skicka notiser. Tryck på Tillåt, så kommer en provnotis inom en halv
            minut.
          </p>
        </form>
      )}
    </>
  );
}

/** De senaste notiserna, den nyaste överst. */
function Senaste() {
  const [lista, setLista] = useState<{ notiser: Meddelande[]; nu: number }>({ notiser: [], nu: 0 });

  useEffect(() => {
    const uppdatera = () => {
      lasNotiser().then((notiser) => setLista({ notiser, nu: Date.now() }), console.error);
    };
    uppdatera();
    const timer = setInterval(uppdatera, 30_000);
    navigator.serviceWorker.addEventListener("message", uppdatera);
    document.addEventListener("visibilitychange", uppdatera);
    return () => {
      clearInterval(timer);
      navigator.serviceWorker.removeEventListener("message", uppdatera);
      document.removeEventListener("visibilitychange", uppdatera);
    };
  }, []);

  if (lista.notiser.length === 0) {
    return <Ruta>Här hamnar numret att ringa när någon har öppnat demon.</Ruta>;
  }
  return (
    <>
      <p className="mt-3 text-[15px] text-muted">Säg inte att du såg dem titta.</p>
      <ul className="mt-6 grid gap-4">
        {lista.notiser.map((notis) => (
          <li key={notis.id} className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-sm font-semibold text-moss">{nar(notis.tid, lista.nu)}</p>
            <h2 className="mt-1 break-words font-display text-2xl leading-tight text-ink">{notis.rubrik}</h2>
            <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed text-muted">{notis.text}</p>
            <div className="mt-4 grid gap-2 empty:hidden">
              {notis.knappar.map(({ text, href }, i) => (
                <a key={href} href={href} className={cn(i ? knapp.sekundar : knapp.primar, "min-h-14 w-full text-base")}>
                  {text}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

async function lasNotiser(): Promise<Meddelande[]> {
  const cache = await caches.open(SPARADE);
  const notiser = await Promise.all(
    (await cache.keys()).map(async (nyckel): Promise<Meddelande[]> => {
      const sparad = await cache.match(nyckel);
      return sparad ? [await sparad.json()] : [];
    }),
  );
  return notiser.flat().sort((a, b) => b.tid - a.tid);
}

/** "nyss", "för 3 min sedan", "idag 14:46" eller "lör 26 dec. 14:46". */
function nar(tid: number, nu: number): string {
  const minuter = Math.floor((nu - tid) / 60_000);
  if (minuter < 1) return "nyss";
  if (minuter < 60) return `för ${minuter} min sedan`;
  const da = new Date(tid);
  const idag = da.toDateString() === new Date(nu).toDateString();
  const dag = idag ? "idag" : da.toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" });
  return `${dag} ${da.toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" })}`;
}

function HorsInte() {
  return (
    <details className="mt-8 rounded-2xl border border-line px-5 py-4 text-[15px] leading-relaxed text-muted">
      <summary className="cursor-pointer font-semibold text-ink">Hörs det inte när någon tittar?</summary>
      <p className="mt-2">
        {arIphone()
          ? "Öppna Inställningar, Notiser och Demobesök, och slå på Ljud. Mobilen får inte stå på ljudlöst eller ha en fokus på."
          : "Håll fingret på notisen och tryck på kugghjulet. Där väljer du ljud och hur notisen syns. Mobilen får inte stå på ljudlöst eller Stör ej."}{" "}
        Utanför tiderna i appen kommer notisen alltid utan ljud.
      </p>
    </details>
  );
}

function Rubrik({ titel, children }: { titel: string; children?: ReactNode }) {
  return (
    <header>
      <p className="eyebrow">Demobesök</p>
      <h1 className="mt-3 font-display text-[2rem] leading-[1.1] tracking-tight text-ink">{titel}</h1>
      {children ? <p className="mt-3 text-[15px] leading-relaxed text-muted">{children}</p> : null}
    </header>
  );
}

function Ruta({ children }: { children: ReactNode }) {
  return (
    <div className="mt-8 rounded-2xl border border-line bg-surface p-5 text-[15px] leading-relaxed text-muted">
      {children}
    </div>
  );
}

function Fel({ text }: { text: string }) {
  return (
    <div role="alert">
      <FormError>{text}</FormError>
    </div>
  );
}
