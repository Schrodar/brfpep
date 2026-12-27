import { createCipheriv, createECDH, createHmac, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

/**
 * Webbpush utan extra paket: krypterar ett meddelande och lämnar det till pushtjänsten som hör till
 * mottagarens webbläsare (Google, Apple, Mozilla eller Microsoft). Den väcker mobilen.
 *
 * Meddelandet krypteras med nyckeln som webbläsaren gav när notiserna slogs på (RFC 8291), så
 * pushtjänsten kan inte läsa det. Att det kommer från demon visar en signatur (VAPID, RFC 8292) med en
 * nyckel som härleds ur DEMO_LINK_SECRET, så ingen ny hemlighet behövs. Testerna (webbpush.test.ts)
 * räknar efter exemplet i RFC 8291.
 */

/** Adressen och nycklarna som webbläsaren gav (PushSubscription), nycklarna i base64url. */
export interface Mottagare {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const KURVA = "prime256v1";
/** Så länge försöker pushtjänsten när mobilen är avstängd eller saknar nät. */
const SPARAS_S = 12 * 60 * 60;
/**
 * Ett tillfälligt fel (nätet, 429 eller 5xx) prövas igen efter så här lång tid. Det gör också 404 och 410:
 * de betyder att mobilen inte finns, men Google kan svara så i några sekunder när den nyss har kopplats.
 */
const FORSOK_IGEN_MS = [2_000, 10_000];
const TIDSGRANS_MS = 10_000;
/** Servern anropar bara de här tjänsterna, vilken adress som än skickas in. */
const PUSHTJANSTER = [".googleapis.com", ".google.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"];

export function arPushtjanst(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port } = new URL(endpoint);
  return protocol === "https:" && port === "" && PUSHTJANSTER.some((slut) => hostname.endsWith(slut));
}

const b64 = (data: Buffer | string) => Buffer.from(data).toString("base64url");

function nyckelpar(hemlighet: string) {
  const privat = createHmac("sha256", hemlighet).update("\u0000webbpush").digest();
  const kurva = createECDH(KURVA);
  kurva.setPrivateKey(privat);
  return { privat, publik: kurva.getPublicKey() };
}

/** Demons publika nyckel. Webbläsaren behöver den när notiserna slås på (applicationServerKey). */
export function publikNyckel(hemlighet: string): string {
  return b64(nyckelpar(hemlighet).publik);
}

/** Authorization-rubriken. avsandare är sajtens adress, dit pushtjänsten kan höra av sig. */
export function vapid(endpoint: string, hemlighet: string, avsandare: string, nu = Date.now()): string {
  const { privat, publik } = nyckelpar(hemlighet);
  const uppgifter = { aud: new URL(endpoint).origin, exp: Math.floor(nu / 1000) + SPARAS_S, sub: avsandare };
  const text = `${b64(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64(JSON.stringify(uppgifter))}`;
  const key = createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: b64(privat), x: b64(publik.subarray(1, 33)), y: b64(publik.subarray(33)) },
  });
  const signatur = sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${text}.${b64(signatur)}, k=${b64(publik)}`;
}

function harled(salt: Buffer, nyckel: Buffer, info: Buffer, langd: number): Buffer {
  return Buffer.from(hkdfSync("sha256", nyckel, salt, info, langd));
}

/** Meddelandet krypterat för mottagaren (aes128gcm). fast: saltet och nyckeln, så att testet får ett känt svar. */
export function kryptera(text: string, mottagare: Mottagare, fast?: { salt: Buffer; privat: Buffer }): Buffer {
  const kurva = createECDH(KURVA);
  if (fast) kurva.setPrivateKey(fast.privat);
  else kurva.generateKeys();
  const publik = kurva.getPublicKey();
  const deras = Buffer.from(mottagare.p256dh, "base64url");
  const salt = fast?.salt ?? randomBytes(16);
  const gemensam = harled(
    Buffer.from(mottagare.auth, "base64url"),
    kurva.computeSecret(deras),
    Buffer.concat([Buffer.from("WebPush: info\0"), deras, publik]),
    32,
  );
  const chiffer = createCipheriv(
    "aes-128-gcm",
    harled(salt, gemensam, Buffer.from("Content-Encoding: aes128gcm\0"), 16),
    harled(salt, gemensam, Buffer.from("Content-Encoding: nonce\0"), 12),
  );
  const postlangd = Buffer.alloc(4);
  postlangd.writeUInt32BE(4096);
  return Buffer.concat([
    salt,
    postlangd,
    Buffer.from([publik.length]),
    publik,
    chiffer.update(text, "utf8"),
    chiffer.update(Buffer.from([2])), // allt ryms i en post, och 2 märker den sista (RFC 8188)
    chiffer.final(),
    chiffer.getAuthTag(),
  ]);
}

/**
 * Skickar meddelandet. fel: varför det inte gick, annars tomt. borta: pushtjänsten känner inte till mobilen,
 * oftast för att den har slutat ta emot notiser. Kastar aldrig.
 */
export async function skicka(
  meddelande: string,
  mottagare: Mottagare,
  { hemlighet, avsandare }: { hemlighet: string; avsandare: string },
): Promise<{ borta: boolean; fel: string }> {
  let borta = false;
  let fel = "";
  for (const paus of [0, ...FORSOK_IGEN_MS]) {
    if (paus) await new Promise((vidare) => setTimeout(vidare, paus));
    try {
      const svar = await fetch(mottagare.endpoint, {
        method: "POST",
        headers: {
          Authorization: vapid(mottagare.endpoint, hemlighet, avsandare),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: String(SPARAS_S),
          Urgency: "high",
        },
        body: new Uint8Array(kryptera(meddelande, mottagare)),
        cache: "no-store",
        signal: AbortSignal.timeout(TIDSGRANS_MS),
      });
      if (svar.ok) return { borta: false, fel: "" };
      borta = svar.status === 404 || svar.status === 410;
      fel = borta
        ? "Mobilen tar inte emot notiser längre. Koppla den igen."
        : `Pushtjänsten svarade ${svar.status}. ${(await svar.text()).slice(0, 200)}`.trim();
      if (!borta && svar.status !== 429 && svar.status < 500) break;
    } catch (orsak) {
      borta = false;
      fel = `Pushtjänsten gick inte att nå (${orsak instanceof Error ? orsak.name : String(orsak)}).`;
    }
  }
  return { borta, fel };
}
