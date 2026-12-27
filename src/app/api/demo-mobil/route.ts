import { NextResponse, type NextRequest } from "next/server";
import { apiHinder } from "@/lib/demo";
import { kopplaFran, mobilstatus, nyKod, prova, ringlistaSchema, sparaRinglista } from "@/lib/mobilnotis";

export const dynamic = "force-dynamic";

/**
 * Webcrawlerns del av notisen i mobilen (se src/lib/mobilnotis.ts), med samma nyckel som
 * /api/demo-handelser:
 *
 *   GET                    mobilerna som är kopplade
 *   PUT    <ringlistan>    byt ringlistan
 *   POST   {gor: "kod"}    ta fram en engångskod för att koppla en mobil: {kod, till}
 *   POST   {gor: "prova"}  skicka provnotisen
 *   DELETE ?id=<id>        koppla från en mobil
 *
 * Alla utom koden svarar med mobilerna som de är efteråt.
 */
export async function GET(request: NextRequest) {
  return svara(request, async () => {});
}

export async function PUT(request: NextRequest) {
  return svara(request, async () => {
    const lista = ringlistaSchema.safeParse(await request.json().catch(() => null));
    if (!lista.success) {
      const { path, message } = lista.error.issues[0];
      return svar(400, { fel: `Ringlistan går inte att använda (${path.join(".")}: ${message}).` });
    }
    await sparaRinglista(lista.data);
  });
}

export async function POST(request: NextRequest) {
  return svara(request, async () => {
    const { gor } = (await request.json().catch(() => null)) ?? {};
    if (gor === "kod") return svar(200, await nyKod());
    if (gor !== "prova") return svar(400, { fel: "gor ska vara kod eller prova." });
    await prova();
  });
}

export async function DELETE(request: NextRequest) {
  return svara(request, () => kopplaFran({ id: Number(request.nextUrl.searchParams.get("id")) || 0 }));
}

async function svara(request: NextRequest, arbete: () => Promise<NextResponse | void>) {
  const hinder = await apiHinder(request.headers);
  if (hinder) return svar(hinder.status, { fel: hinder.fel });
  try {
    return (await arbete()) ?? svar(200, await mobilstatus());
  } catch (fel) {
    console.error("[demo-mobil]", fel);
    return svar(503, { fel: "Databasen svarar inte." });
  }
}

function svar(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
