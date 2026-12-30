/**
 * Demoläget: säljbrevets personliga länk (/?f=<namn>&s=<signatur>) gör att demon hälsar
 * föreningen välkommen med dess eget namn.
 *
 * Länken signeras av webcrawlern (mejl.signatur: HMAC-SHA256 i hex, de första 32 tecknen)
 * med DEMO_LINK_SECRET – samma hemlighet ska finnas här. Routen /api/demo-lank (dit proxyn
 * skriver om länken) kontrollerar signaturen på servern och sätter cookien; webbläsaren läser
 * bara namnet. En länk som någon annan hittat på kan alltså aldrig få demon att visa
 * godtycklig text. Routen noterar också att länken öppnades, så att webcrawlern ser vilka
 * föreningar som tittat (se src/lib/demo-handelser.ts).
 *
 * Allt är avstängt om inte DEMO_MODE=true.
 */

export const DEMO_COOKIE = "demo_forening";
/**
 * Bevis på vilken förenings länk besökaren kom från (se lankbevis). httpOnly: bara servern
 * läser det, när kontaktformuläret skickas eller webbläsaren bekräftar besöket.
 */
export const DEMO_LANK_COOKIE = "demo_lank";
/**
 * Kortlivad flagga (inte httpOnly) som säger åt webbläsaren att bekräfta ett riktigt besök via
 * POST /api/demo-bekrafta. Rensas direkt efter bekräftelsen, och sätts aldrig för prov=1.
 */
export const DEMO_BEKRAFTA_COOKIE = "demo_bekrafta";
/** Visningsläget för adminpanelen (se src/lib/demo-admin.ts). */
export const DEMO_ADMIN_COOKIE = "demo_admin";
/**
 * Föreningens adress och organisationsnummer från demolänken (se DemoFakta), som JSON.
 * Läses av webbläsaren, liksom namnet.
 */
export const DEMO_FAKTA_COOKIE = "demo_fakta";
export const DEMO_MAX_LANGD = 80;
const SIGNATURLANGD = 32;

export function demolageAktivt(): boolean {
  return process.env.DEMO_MODE === "true";
}

/**
 * Föreningen så som demon visar den. I demoläget används inte kortnamnet, så att
 * sidhuvud, meny, sidfot och fliktitel säger samma namn ("Brf Pep", inte "Brf pep").
 * Namnet från en personlig demolänk byts sedan in i webbläsaren: se DemoNamn och
 * DemoTitel i src/components/demo/.
 */
export function somDemon<T extends { shortName: string }>(association: T): T {
  return demolageAktivt() ? { ...association, shortName: "" } : association;
}

/** Namnet visas bara som text: utan kontrolltecken, på en rad och med begränsad längd. */
export function stadaNamn(namn: string): string {
  return namn
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DEMO_MAX_LANGD);
}

async function signatur(text: string, hemlighet: string): Promise<string> {
  const kodare = new TextEncoder();
  const nyckel = await crypto.subtle.importKey(
    "raw",
    kodare.encode(hemlighet),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", nyckel, kodare.encode(text));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, SIGNATURLANGD);
}

/** Jämförelse i konstant tid, så att svarstiden inte avslöjar hur lik en gissad signatur är. */
export function likaSakert(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let skillnad = 0;
  for (let i = 0; i < a.length; i++) skillnad |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return skillnad === 0;
}

export async function verifieraDemolank(
  namn: string,
  sig: string,
  hemlighet: string,
): Promise<boolean> {
  if (!namn || !hemlighet || sig.length !== SIGNATURLANGD) return false;
  return likaSakert(await signatur(namn, hemlighet), sig.toLowerCase());
}

/*
 * Härledda värden börjar med ett nolltecken, som ett föreningsnamn aldrig innehåller
 * (stadaNamn tar bort kontrolltecken, och webcrawlern signerar bara föreningsnamn). Inget
 * av dem kan därför vara signaturen i en demolänk, och tvärtom.
 */

/**
 * Nyckeln som webcrawlern hämtar demons händelser med (GET /api/demo-handelser) och sköter
 * notisen i mobilen med (/api/demo-mobil). Den härleds ur DEMO_LINK_SECRET, så ingen ny
 * hemlighet behövs. Webcrawlern räknar likadant (demohandelser.api_nyckel).
 */
export function apiNyckel(hemlighet: string): Promise<string> {
  return signatur("\u0000demohandelser", hemlighet);
}

/**
 * Vad som hindrar webcrawlern från att använda sina routes, eller null när nyckeln stämmer. Utan
 * demoläge eller hemlighet finns de inte (404).
 */
export async function apiHinder(headers: Headers): Promise<{ status: number; fel: string } | null> {
  const hemlighet = process.env.DEMO_LINK_SECRET ?? "";
  if (!demolageAktivt() || !hemlighet) return { status: 404, fel: "Finns inte." };
  const auth = headers.get("authorization") ?? "";
  return likaSakert(auth, `Bearer ${await apiNyckel(hemlighet)}`) ? null : { status: 401, fel: "Fel nyckel." };
}

/**
 * Värdet i cookien demo_lank: länkens signatur och en kontrollsumma över den. Namn-cookien
 * kan besökaren ändra själv, men beviset går inte att hitta på utan hemligheten.
 */
export async function lankbevis(sig: string, hemlighet: string): Promise<string> {
  const s = sig.toLowerCase();
  return `${s}.${await signatur(`\u0000lank:${s}`, hemlighet)}`;
}

/**
 * Uppgifter om föreningen som demolänken kan ha med utöver namnet, ur webcrawlerns register:
 * gatuadress, postnummer och ort (bara när adressen är föreningens egen, aldrig en c/o-,
 * box- eller förvaltaradress) och organisationsnummer. Demon visar dem i sidfoten, i menyn och
 * under För mäklare, i stället för demoföreningens.
 */
export interface DemoFakta {
  adress: string;
  postnummer: string;
  ort: string;
  orgnr: string;
}

/** Länkens parametrar för uppgifterna, i den ordning de signeras. */
export const FAKTA_PARAMETRAR = [
  ["a", "adress"],
  ["pn", "postnummer"],
  ["o", "ort"],
  ["n", "orgnr"],
] as const satisfies readonly (readonly [string, keyof DemoFakta])[];

/** Parametern med uppgifternas egen signatur. Namnets signatur (s) är oförändrad. */
export const FAKTA_SIGNATUR = "t";

/**
 * Texten som uppgifternas signatur räknas på: namnet och uppgifterna, åtskilda av
 * kontrolltecken. Den börjar med ett kontrolltecken, så den kan aldrig vara ett
 * föreningsnamn eller något av de härledda värdena (som börjar med ett nolltecken).
 * Webcrawlern räknar likadant (mejl.faktatext).
 */
export function faktatext(namn: string, fakta: DemoFakta): string {
  return ["\u0001fakta", namn, ...FAKTA_PARAMETRAR.map(([, falt]) => fakta[falt])].join("\u001f");
}

/** Uppgifterna ur länkens parametrar (saknade blir tomma), eller null om länken inte har några. */
export function faktaUrLank(params: URLSearchParams): DemoFakta | null {
  if (!FAKTA_PARAMETRAR.some(([parameter]) => params.has(parameter))) return null;
  const fakta: DemoFakta = { adress: "", postnummer: "", ort: "", orgnr: "" };
  for (const [parameter, falt] of FAKTA_PARAMETRAR) fakta[falt] = params.get(parameter) ?? "";
  return fakta;
}

export async function verifieraFakta(
  namn: string,
  fakta: DemoFakta,
  sig: string,
  hemlighet: string,
): Promise<boolean> {
  if (!namn || !hemlighet || sig.length !== SIGNATURLANGD) return false;
  return likaSakert(await signatur(faktatext(namn, fakta), hemlighet), sig.toLowerCase());
}

/** Uppgifterna städade som namnet: utan kontrolltecken, på en rad och med begränsad längd. */
function stadaFakta(varde: Record<string, unknown>): DemoFakta {
  const fakta: DemoFakta = { adress: "", postnummer: "", ort: "", orgnr: "" };
  for (const [, falt] of FAKTA_PARAMETRAR) {
    const text = varde[falt];
    fakta[falt] = typeof text === "string" ? stadaNamn(text) : "";
  }
  return fakta;
}

/** Värdet i cookien demo_fakta. */
export function faktaCookie(fakta: DemoFakta): string {
  return JSON.stringify(stadaFakta({ ...fakta }));
}

/** Uppgifterna ur cookiens JSON, eller null om den saknas, är tom eller inte går att läsa. */
export function tolkaFakta(json: string | null): DemoFakta | null {
  if (!json) return null;
  try {
    const varde: unknown = JSON.parse(json);
    if (!varde || typeof varde !== "object") return null;
    const fakta = stadaFakta(varde as Record<string, unknown>);
    return Object.values(fakta).some(Boolean) ? fakta : null;
  } catch {
    return null;
  }
}

/**
 * Skriptet som körs först i <body> i demoläget, innan sidan ritas. Har besökaren kommit via en
 * personlig demolänk får <html> attributet data-demo-personlig, och globals.css döljer då
 * demoföreningens namn och uppgifter ([data-demo-standard]) tills React har bytt in
 * föreningens egna. Fliktiteln byts direkt, också om Next strömmar in <title> senare.
 * Den som öppnar sin länk ser alltså aldrig demoföreningens namn, inte ens medan sidan laddas.
 */
export function demoSkript(demonamn: string): string {
  const d = JSON.stringify(demonamn).replace(/</g, "\\u003c");
  return (
    "(function(){try{" +
    `var m=document.cookie.match(/(?:^|; )${DEMO_COOKIE}=([^;]+)/);if(!m)return;` +
    `var n=decodeURIComponent(m[1]).slice(0,${DEMO_MAX_LANGD});if(!n)return;` +
    'document.documentElement.setAttribute("data-demo-personlig","");' +
    `var d=${d};` +
    "var f=function(){var t=document.title;if(d&&t.indexOf(d)!==-1&&t.indexOf(n)===-1)document.title=t.split(d).join(n)};" +
    "f();var o=new MutationObserver(f);o.observe(document.documentElement,{childList:true,subtree:true,characterData:true});" +
    'addEventListener("load",function(){f();setTimeout(function(){o.disconnect()},2000)})' +
    "}catch(e){}})();"
  );
}

/**
 * Priset som säljbrevet nämner, från demolänken: hela kronor i månaden inklusive moms, och för
 * ett kampanjbrev sista dagen det gäller ('ÅÅÅÅ-MM-DD', annars tom). Rundturen visar det i stället
 * för sitt eget pris (STANDARDPRIS i guidad-visning/kapitel.ts) till och med den dagen, så att
 * brevet och demon alltid säger samma sak.
 */
export interface DemoPris {
  kr: number;
  till: string;
}

/** Priset från demolänken (se DemoPris), som JSON. Läses av webbläsaren, liksom namnet. */
export const DEMO_PRIS_COOKIE = "demo_pris";
/** Länkens parametrar för priset och sista dagen, och prisets egen signatur. */
export const PRIS_PARAMETER = "p";
export const PRIS_TILL_PARAMETER = "pd";
export const PRIS_SIGNATUR = "ps";
const STORSTA_PRIS = 99_999;

/**
 * Texten som prisets signatur räknas på: namnet, priset och sista dagen. Den börjar med ett annat
 * kontrolltecken än faktatext, så de två kan aldrig ge samma signatur. Webcrawlern räknar
 * likadant (mejl.pristext).
 */
export function pristext(namn: string, pris: DemoPris): string {
  return ["\u0002pris", namn, String(pris.kr), pris.till].join("\u001f");
}

function giltigtDatum(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const dag = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(dag.getTime()) && dag.toISOString().slice(0, 10) === text;
}

/** Ett pris som demon kan visa: heltal 1–99 999 kr och en giltig sista dag eller ingen. */
function giltigtPris(kr: unknown, till: unknown): DemoPris | null {
  if (typeof kr !== "number" || !Number.isInteger(kr) || kr < 1 || kr > STORSTA_PRIS) return null;
  if (typeof till !== "string" || (till !== "" && !giltigtDatum(till))) return null;
  return { kr, till };
}

/** Priset ur länkens parametrar, eller null om länken inte har något giltigt. */
export function prisUrLank(params: URLSearchParams): DemoPris | null {
  const kr = params.get(PRIS_PARAMETER);
  if (kr === null || !/^[1-9]\d{0,4}$/.test(kr)) return null;
  return giltigtPris(Number(kr), params.get(PRIS_TILL_PARAMETER) ?? "");
}

export async function verifieraPris(
  namn: string,
  pris: DemoPris,
  sig: string,
  hemlighet: string,
): Promise<boolean> {
  if (!namn || !hemlighet || sig.length !== SIGNATURLANGD) return false;
  return likaSakert(await signatur(pristext(namn, pris), hemlighet), sig.toLowerCase());
}

/** Dagens datum i Sverige, 'ÅÅÅÅ-MM-DD'. */
export function idagISverige(nu: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(nu);
}

/** Sant så länge priset gäller: alltid utan sista dag, annars till och med den dagen (svensk tid). */
export function prisetGaller(pris: DemoPris, idag: string = idagISverige()): boolean {
  return !pris.till || idag <= pris.till;
}

/** Värdet i cookien demo_pris. */
export function prisCookie(pris: DemoPris): string {
  return JSON.stringify({ kr: pris.kr, till: pris.till });
}

/**
 * Priset ur cookiens JSON, eller null om den saknas eller inte går att läsa. Besökaren kan ändra
 * cookien i sin egen webbläsare, som namnet, men aldrig en länk som någon annan öppnar.
 */
export function tolkaPris(json: string | null): DemoPris | null {
  if (!json) return null;
  try {
    const varde: unknown = JSON.parse(json);
    if (!varde || typeof varde !== "object") return null;
    const { kr, till } = varde as Record<string, unknown>;
    return giltigtPris(kr, till ?? "");
  } catch {
    return null;
  }
}

/** Länkens signatur ur ett giltigt bevis, annars null. */
export async function lasLankbevis(varde: string | undefined, hemlighet: string): Promise<string | null> {
  if (!varde || !hemlighet) return null;
  const [sig, kontroll] = varde.split(".");
  if (!sig || !kontroll || sig.length !== SIGNATURLANGD) return null;
  return likaSakert(await signatur(`\u0000lank:${sig}`, hemlighet), kontroll) ? sig : null;
}
