import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_BEKRAFTA_COOKIE,
  DEMO_COOKIE,
  DEMO_LANK_COOKIE,
  demolageAktivt,
  lasLankbevis,
  stadaNamn,
} from "@/lib/demo";
import { arRobotAgent, noteraHandelse, nyligenBekraftad } from "@/lib/demo-handelser";

export const dynamic = "force-dynamic";

/**
 * Klient-bekräftelse av ett demobesök: anropas en gång från besökarens webbläsare
 * (src/components/demo/demo-bekraftelse.tsx) när sidan faktiskt visas för en människa.
 *
 * Skiljer riktiga klick från mejlservrars länkskannare som bara hämtar /api/demo-lank
 * utan att rita sidan eller köra klient-JavaScript. Använder den signerade httpOnly-cookien
 * demo_lank som /api/demo-lank satte, så ingen utomstående kan förfalska en bekräftelse.
 */
export async function POST(request: NextRequest) {
  const hemlighet = process.env.DEMO_LINK_SECRET ?? "";
  if (!demolageAktivt() || !hemlighet) {
    return NextResponse.json({ fel: "Finns inte." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  // Bara från den egna sajten.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? request.headers.get("host");
  if (origin) {
    let ursprung: string | null = null;
    try {
      ursprung = new URL(origin).host;
    } catch {
      ursprung = null;
    }
    if (ursprung !== host) {
      return NextResponse.json({ fel: "Anropet kom inte från sajten." }, { status: 403 });
    }
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin") {
    return NextResponse.json({ fel: "Anropet kom inte från sajten." }, { status: 403 });
  }

  const https = (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https");
  const svar = (body: Record<string, unknown>) => {
    const res = NextResponse.json(body, { status: 200, headers: { "Cache-Control": "no-store" } });
    // Flaggan används bara en gång per öppnad länk.
    res.cookies.set(DEMO_BEKRAFTA_COOKIE, "", {
      path: "/",
      sameSite: "lax",
      secure: https,
      httpOnly: false,
      maxAge: 0,
    });
    return res;
  };

  if (arRobotAgent(request.headers)) {
    return svar({ ok: false });
  }

  const signatur = await lasLankbevis(request.cookies.get(DEMO_LANK_COOKIE)?.value, hemlighet);
  if (!signatur) {
    return svar({ ok: false });
  }

  if (await nyligenBekraftad(signatur, 60)) {
    return svar({ ok: true, redan: true });
  }

  const raNamn = request.cookies.get(DEMO_COOKIE)?.value ?? "";
  const namn = raNamn ? stadaNamn(raNamn) : null;
  await noteraHandelse({
    typ: "bekräftad",
    namn,
    signatur,
    robot: false,
  });

  return svar({ ok: true });
}
