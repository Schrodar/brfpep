import { randomInt } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { skicka, type Mottagare } from "@/lib/webbpush";

/**
 * Notisen i säljarens mobil. Den ringer när någon öppnar sin personliga demolänk eller skickar
 * kontaktformuläret, också när datorn med webcrawlern är avstängd.
 *
 * Webcrawlern lämnar en ringlista (PUT /api/demo-mobil): ett kort per förening som fått brev, med numret
 * att ringa. Mobilen kopplas på sidan /mobil med en engångskod från webcrawlern. När en händelse har
 * sparats i händelseloggen (demo-handelser.ts) avgör notisera om mobilen ska ringa:
 *
 * - Bara föreningar med ett kort ringer. Kunder och avböjda har inget, och den som ska ringas senare
 *   eller har ett möte bokat är tyst till dess (tyst_till).
 * - Ett besök ger en notis, hur många gånger de än klickar. Ett klick strax efter brevet ger ingen, för
 *   det kan vara mejlservern som kontrollerar länken (nyttBesok).
 * - Kontaktformuläret ringer alltid, också från den som inte kom via en personlig länk.
 * - Utanför tiderna i ringlistan kommer notisen utan ljud.
 *
 * Reglerna är desamma som för webcrawlerns Windows-notis (notiser.py och demobesok.py).
 *
 * Kortens nummer kan gå till en styrelseledamot. De ligger bara i demons egen databas, i schemat jnm
 * bredvid händelseloggen, och tas bort när ingen mobil kan ringa eller listan inte förnyats på 90 dagar.
 */

/** Pushtjänsterna vill veta vem som skickar, som en adress de kan höra av sig till. */
const AVSANDARE = "https://byjnm.se";
/** Klick inom en halvtimme från det första är samma besök. */
const SAMMA_BESOK_MS = 30 * 60_000;
const OSAKERT_MS = 2 * 60_000;
const STORSTA_ANTAL_FORSOK = 5;
/** Så länge efter kopplingen kan pushtjänsten sakna mobilen bara för att den är ny. */
const NY_MOBIL_MS = 10 * 60_000;
const GAMMAL_KOD = "Koden gäller inte längre. Tryck på Koppla mobilen i appen igen, så får du en ny.";

const knappSchema = z.object({
  text: z.string().min(1).max(120),
  href: z.string().max(300).regex(/^(tel:|mailto:|https:\/\/)/),
});

const kortSchema = z.object({
  namn: z.string().min(1).max(120),
  /** Raderna i notisen: numret, vems det är och vad föreningen har fått. */
  text: z.string().max(500),
  knappar: z.array(knappSchema).max(4),
  /** När breven och mejlen till föreningen gick. */
  mejlat: z.array(z.iso.datetime()).max(100),
  /** Ring inte innan dess: tiden för nästa samtal eller mötet. */
  tyst_till: z.iso.datetime().nullable(),
});

const klockslagSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const ringlistaSchema = z.object({
  pa: z.boolean(),
  fran: klockslagSchema,
  till: klockslagSchema,
  /** Korten efter den personliga länkens signatur. */
  kort: z.record(z.string().regex(/^[0-9a-f]{32}$/), kortSchema),
});

type Knapp = z.infer<typeof knappSchema>;
type Kort = z.infer<typeof kortSchema>;

/** Det som mobilen får. public/mobil-sw.js visar det, och sidan /mobil listar det. */
export interface Meddelande {
  id: string;
  rubrik: string;
  text: string;
  knappar: Knapp[];
  /** När det hände, i millisekunder. */
  tid: number;
  /** Utan ljud, till exempel på natten. */
  tyst: boolean;
}

export interface Mobilstatus {
  mobiler: { id: number; enhet: string; kopplad: string; senast: string | null; fel: string }[];
}

interface Handelse {
  id: number;
  typ: "öppnad" | "bekräftad" | "kontakt";
  namn: string | null;
  signatur: string | null;
  uppgifter?: Record<string, string>;
}

type Mobil = Mottagare & { id: number; kopplad: Date };

const TABELLER = [
  "CREATE SCHEMA IF NOT EXISTS jnm",
  `CREATE TABLE IF NOT EXISTS jnm.mobiler (
    id serial PRIMARY KEY,
    endpoint text NOT NULL UNIQUE,
    p256dh text NOT NULL,
    auth text NOT NULL,
    enhet text NOT NULL,
    kopplad timestamptz NOT NULL DEFAULT now(),
    senast timestamptz,
    fel text NOT NULL DEFAULT '',
    borta boolean NOT NULL DEFAULT false
  )`,
  // De två sista har högst en rad: den senaste listan och den senaste koden.
  `CREATE TABLE IF NOT EXISTS jnm.ringlista (
    id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    andrad timestamptz NOT NULL DEFAULT now(),
    innehall jsonb NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS jnm.mobilkod (
    id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    kod text NOT NULL,
    till timestamptz NOT NULL,
    forsok int NOT NULL DEFAULT 0
  )`,
];

let tabellerna: Promise<void> | null = null;

function skapaTabellerna(): Promise<void> {
  tabellerna ??= (async () => {
    for (const tabell of TABELLER) await prisma.$executeRawUnsafe(tabell);
  })().catch((fel: unknown) => {
    tabellerna = null; // nästa anrop försöker igen
    throw fel;
  });
  return tabellerna;
}

/** Mobilerna som kan ringa. */
async function hamtaMobiler(): Promise<Mobil[]> {
  await skapaTabellerna();
  return prisma.$queryRaw<Mobil[]>`SELECT id, endpoint, p256dh, auth, kopplad FROM jnm.mobiler WHERE NOT borta`;
}

/** Skickar en notis om händelsen när den ska ge en. Kastar aldrig. */
export async function notisera(handelse: Handelse): Promise<void> {
  try {
    const mobiler = await hamtaMobiler();
    if (mobiler.length === 0) return;
    const meddelande = await meddelandeOm(handelse, new Date());
    if (meddelande) await sand(mobiler, meddelande);
  } catch (fel) {
    console.error("[mobilnotis] Notisen skickades inte:", fel);
  }
}

async function meddelandeOm(handelse: Handelse, nu: Date): Promise<Meddelande | null> {
  const signatur = handelse.signatur ?? "";
  await prisma.$executeRawUnsafe("DELETE FROM jnm.ringlista WHERE andrad < now() - interval '90 days'");
  const [lista] = await prisma.$queryRaw<{ pa: boolean; fran: string; till: string; kort: Kort | null }[]>`
    SELECT innehall->'pa' AS pa, innehall->>'fran' AS fran, innehall->>'till' AS till,
      innehall->'kort'->${signatur}::text AS kort FROM jnm.ringlista`;
  if (lista && !lista.pa) return null;
  const kort = lista?.kort ?? null;
  const grund = { id: String(handelse.id), tid: nu.getTime(), tyst: !farLata(nu, lista?.fran, lista?.till) };
  if (handelse.typ === "kontakt") return { ...grund, ...omKontakten(handelse, kort) };

  if (!kort || (kort.tyst_till && nu < new Date(kort.tyst_till))) return null;
  const klick = await prisma.$queryRaw<{ tid: Date; typ: string }[]>`SELECT tid, typ FROM jnm.demohandelser
    WHERE signatur = ${signatur} AND NOT robot AND typ IN ('öppnad', 'bekräftad')
      AND id <= ${handelse.id}::bigint ORDER BY id`;
  const besok = nyttBesok(
    klick.map(({ tid, typ }) => ({ tid: tid.getTime(), bekraftad: typ === "bekräftad" })),
    kort.mejlat.map((tid) => Date.parse(tid)),
  );
  if (!besok) return null;
  return {
    ...grund,
    rubrik: `${kort.namn} öppnade demon${besok > 1 ? " igen" : ""}`,
    text: kort.text,
    knappar: kort.knappar,
  };
}

export type BesokKlick = number | { tid: number; bekraftad?: boolean };

/**
 * Vilket besök i ordningen det sista klicket är, eller null när det inte ska ringa: besöket har redan
 * ringt, eller så kom klicket inom två minuter efter ett brev utan klient-bekräftelse. Kommer en
 * klient-bekräftelse (typ='bekräftad') från webbläsaren, eller ett klick senare under samma besök,
 * ringer det då. Tiderna är i millisekunder, klicken i ordning.
 */
export function nyttBesok(klick: BesokKlick[], mejlat: number[]): number | null {
  const normal = klick.map((k) => (typeof k === "number" ? { tid: k, bekraftad: false } : k));
  const osaker = (tid: number) => mejlat.some((brev) => tid >= brev && tid - brev <= OSAKERT_MS);
  const arSaker = (k: { tid: number; bekraftad?: boolean }) => Boolean(k.bekraftad) || !osaker(k.tid);
  const besok: { tid: number; bekraftad?: boolean }[][] = [];
  for (const k of normal) {
    const senaste = besok.at(-1);
    if (senaste && k.tid - senaste[0].tid <= SAMMA_BESOK_MS) senaste.push(k);
    else besok.push([k]);
  }
  const detta = besok.at(-1);
  if (!detta || !arSaker(detta.at(-1)!) || detta.slice(0, -1).some(arSaker)) return null;
  return besok.filter((klicken) => klicken.some(arSaker)).length;
}

/** Sant när klockan i Sverige är mellan tiderna i ringlistan, eller mellan 8 och 21 innan den har kommit. */
export function farLata(nu: Date, fran = "08:00", till = "21:00"): boolean {
  const klockan = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    hour: "2-digit",
    minute: "2-digit",
  }).format(nu);
  return fran <= klockan && klockan < till;
}

/** Notisen om kontaktformuläret. Numret som de skrev går före kortets, för de bad om att bli uppringda där. */
export function omKontakten(
  { namn, uppgifter = {} }: Pick<Handelse, "namn" | "uppgifter">,
  kort: Pick<Kort, "namn" | "knappar"> | null,
): Pick<Meddelande, "rubrik" | "text" | "knappar"> {
  const { telefon = "", epost, meddelande } = uppgifter;
  const siffror = telefon.replace(/[^\d+]/g, "");
  const ring = siffror ? [{ text: `Ring ${telefon}`, href: `tel:${siffror}` }] : (kort?.knappar ?? []);
  const vem = [uppgifter.namn, telefon].filter(Boolean).join(" · ");
  return {
    rubrik: `${kort?.namn ?? (namn || uppgifter.namn || "Någon")} skrev i kontaktformuläret`,
    text: [vem, meddelande].filter(Boolean).join(": ").slice(0, 400),
    knappar: epost ? [...ring, { text: `Mejla ${epost}`, href: `mailto:${epost}` }] : ring,
  };
}

async function sand(mobiler: Mobil[], meddelande: Meddelande): Promise<void> {
  const avsandare = { hemlighet: process.env.DEMO_LINK_SECRET ?? "", avsandare: AVSANDARE };
  await Promise.all(
    mobiler.map(async (mobil) => {
      const { borta, fel } = await skicka(JSON.stringify(meddelande), mobil, avsandare);
      if (!fel) {
        await prisma.$executeRaw`UPDATE jnm.mobiler SET fel = '', senast = now() WHERE id = ${mobil.id}`;
      } else if (borta && Date.now() - mobil.kopplad.getTime() < NY_MOBIL_MS) {
        const inteAn = "Mobilen går inte att nå än. Tryck på Prova i mobilen om en stund.";
        await prisma.$executeRaw`UPDATE jnm.mobiler SET fel = ${inteAn} WHERE id = ${mobil.id}`;
      } else {
        // Raden ligger kvar, så att webcrawlern kan visa att mobilen inte ringer.
        await prisma.$executeRaw`UPDATE jnm.mobiler SET fel = ${fel}, borta = ${borta} WHERE id = ${mobil.id}`;
        await rensaRinglistan();
      }
    }),
  );
}

/** Numren behövs bara så länge någon mobil kan ringa. */
async function rensaRinglistan(): Promise<void> {
  await prisma.$executeRaw`DELETE FROM jnm.ringlista
    WHERE NOT EXISTS (SELECT 1 FROM jnm.mobiler WHERE NOT borta)`;
}

/** Skickar provnotisen till alla mobiler, eller bara till en. Hur det gick står sedan i mobilstatus. */
export async function prova(endpoint?: string): Promise<void> {
  const mobiler = await hamtaMobiler();
  await sand(endpoint ? mobiler.filter((mobil) => mobil.endpoint === endpoint) : mobiler, {
    id: `prov-${Date.now()}`,
    rubrik: "Så här låter det när någon öppnar demon",
    text: "Då står numret att ringa här. Tryck på notisen, så öppnas sidan med ringknappen.",
    knappar: [],
    tid: Date.now(),
    tyst: false,
  });
}

export async function mobilstatus(): Promise<Mobilstatus> {
  await skapaTabellerna();
  const mobiler = await prisma.$queryRaw<
    { id: number; enhet: string; kopplad: Date; senast: Date | null; fel: string }[]
  >`SELECT id, enhet, kopplad, senast, fel FROM jnm.mobiler ORDER BY id`;
  return {
    mobiler: mobiler.map((mobil) => ({
      ...mobil,
      kopplad: mobil.kopplad.toISOString(),
      senast: mobil.senast?.toISOString() ?? null,
    })),
  };
}

/** Byter ringlistan. Finns det ingen mobil som kan ringa sparas ingenting. */
export async function sparaRinglista(lista: z.infer<typeof ringlistaSchema>): Promise<void> {
  await skapaTabellerna();
  await prisma.$executeRaw`INSERT INTO jnm.ringlista (id, innehall)
    SELECT 1, ${JSON.stringify(lista)}::jsonb WHERE EXISTS (SELECT 1 FROM jnm.mobiler WHERE NOT borta)
    ON CONFLICT (id) DO UPDATE SET innehall = excluded.innehall, andrad = now()`;
}

/** En ny engångskod för att koppla en mobil. Den gäller i tio minuter, och den förra slutar gälla. */
export async function nyKod(): Promise<{ kod: string; till: string }> {
  await skapaTabellerna();
  const kod = String(randomInt(1_000_000)).padStart(6, "0");
  const [{ till }] = await prisma.$queryRaw<{ till: Date }[]>`INSERT INTO jnm.mobilkod (kod, till)
    VALUES (${kod}, now() + interval '10 minutes')
    ON CONFLICT (id) DO UPDATE SET kod = excluded.kod, till = excluded.till, forsok = 0 RETURNING till`;
  return { kod, till: till.toISOString() };
}

/** Kopplar mobilen när koden stämmer. Returnerar annars vad som är fel. */
export async function koppla(mottagare: Mottagare, enhet: string, kod: string): Promise<string | null> {
  await skapaTabellerna();
  const [ratt] = await prisma.$queryRaw<{ kod: string }[]>`UPDATE jnm.mobilkod SET forsok = forsok + 1
    WHERE till > now() AND forsok < ${STORSTA_ANTAL_FORSOK} RETURNING kod`;
  if (!ratt) return GAMMAL_KOD;
  if (ratt.kod !== kod) return "Koden stämmer inte. Jämför med den som står i appen.";
  // Den som tar bort koden får använda den, så att den bara räcker till en mobil.
  if (!(await prisma.$executeRaw`DELETE FROM jnm.mobilkod WHERE kod = ${kod}`)) return GAMMAL_KOD;
  await prisma.$executeRaw`INSERT INTO jnm.mobiler (endpoint, p256dh, auth, enhet)
    VALUES (${mottagare.endpoint}, ${mottagare.p256dh}, ${mottagare.auth}, ${enhet})
    ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, enhet = excluded.enhet,
      kopplad = now(), fel = '', borta = false`;
  // Troligen samma mobil som kopplas igen.
  await prisma.$executeRaw`DELETE FROM jnm.mobiler WHERE borta`;
  return null;
}

export async function arKopplad(endpoint: string): Promise<boolean> {
  await skapaTabellerna();
  const rader = await prisma.$queryRaw<unknown[]>`SELECT 1 FROM jnm.mobiler
    WHERE endpoint = ${endpoint} AND NOT borta`;
  return rader.length > 0;
}

/** Tar bort mobilen, och ringlistan när det var den sista. */
export async function kopplaFran({ id = 0, endpoint = "" }: { id?: number; endpoint?: string }): Promise<void> {
  await skapaTabellerna();
  await prisma.$executeRaw`DELETE FROM jnm.mobiler WHERE id = ${id} OR endpoint = ${endpoint}`;
  await rensaRinglistan();
}
