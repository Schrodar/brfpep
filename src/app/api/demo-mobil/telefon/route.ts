import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { demolageAktivt } from "@/lib/demo";
import { arKopplad, koppla, kopplaFran, prova } from "@/lib/mobilnotis";
import { arPushtjanst } from "@/lib/webbpush";

export const dynamic = "force-dynamic";

const nyckel = (langd: number) =>
  z.string().refine((text) => Buffer.from(text, "base64url").length === langd, "Fel längd på nyckeln.");

/** Webbläsarens PushSubscription, och koden från webcrawlern när mobilen ska kopplas. */
const kopplingSchema = z.object({
  prenumeration: z.object({
    endpoint: z.string().max(2000).refine(arPushtjanst, "Okänd pushtjänst."),
    keys: z.object({ p256dh: nyckel(65), auth: nyckel(16) }),
  }),
  kod: z.string().max(20).optional(),
});

/**
 * Mobilens del av notisen (sidan /mobil, se src/lib/mobilnotis.ts):
 *
 *   POST   {prenumeration}        är mobilen kopplad? {kopplad}
 *   POST   {prenumeration, kod}   koppla den och skicka provnotisen: {kopplad, fel}
 *   DELETE {endpoint}             koppla från den
 *
 * Bara den som har koden från webcrawlern kan koppla en mobil. endpoint går inte att gissa, så den räcker
 * för resten.
 */
export async function POST(request: NextRequest) {
  return svara(async () => {
    const tolkat = kopplingSchema.safeParse(await request.json().catch(() => null));
    if (!tolkat.success) {
      return svar(400, { kopplad: false, fel: "Webbläsaren stöds inte. Använd Chrome, Edge, Firefox eller Safari." });
    }
    const { kod, prenumeration } = tolkat.data;
    const { endpoint, keys } = prenumeration;
    if (kod === undefined) return svar(200, { kopplad: await arKopplad(endpoint) });
    const fel = await koppla({ endpoint, ...keys }, enhet(request.headers), kod.replace(/\D/g, ""));
    if (fel) return svar(400, { kopplad: false, fel });
    after(() => prova(endpoint));
    return svar(200, { kopplad: true });
  });
}

export async function DELETE(request: NextRequest) {
  return svara(async () => {
    const { endpoint } = (await request.json().catch(() => null)) ?? {};
    if (typeof endpoint === "string") await kopplaFran({ endpoint });
    return svar(200, { kopplad: false });
  });
}

/** Vad mobilen heter i webcrawlern. */
function enhet(headers: Headers): string {
  const ua = headers.get("user-agent") ?? "";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  return /Android/.test(ua) ? "Androidmobil" : "Dator";
}

async function svara(arbete: () => Promise<NextResponse>) {
  if (!demolageAktivt() || !process.env.DEMO_LINK_SECRET) return svar(404, { fel: "Finns inte." });
  try {
    return await arbete();
  } catch (fel) {
    console.error("[demo-mobil]", fel);
    return svar(503, { kopplad: false, fel: "Det gick inte just nu. Försök igen om en stund." });
  }
}

function svar(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
