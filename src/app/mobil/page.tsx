import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { demolageAktivt } from "@/lib/demo";
import { publikNyckel } from "@/lib/webbpush";
import { Mobilnotiser } from "./mobilnotiser";

/**
 * Säljarens sida för notiserna i mobilen (se src/lib/mobilnotis.ts): här kopplas mobilen med en kod från
 * webcrawlern, och här ligger de senaste notiserna med ringknappar. Sidan länkas inte från demon, och utan
 * kod säger den inte vad notiserna gäller.
 */

// DEMO_LINK_SECRET finns när sajten körs men inte när den byggs.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Demobesök" },
  description: "",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#f5f1ea" };

export default function Mobilsida() {
  const hemlighet = process.env.DEMO_LINK_SECRET;
  if (!demolageAktivt() || !hemlighet) notFound();
  return (
    <>
      {/* Mobilen läser bara manifestet och ikonen i <head>. React flyttar dit länkar som står här, men
          det Next har i metadata kan komma efteråt, i <body>. */}
      <link rel="manifest" href="/mobil.webmanifest" />
      <link rel="apple-touch-icon" href="/mobil/ikon-180.png" />
      <main className="mx-auto w-full max-w-md px-5 pb-16 pt-10">
        <Mobilnotiser nyckel={publikNyckel(hemlighet)} />
      </main>
    </>
  );
}
