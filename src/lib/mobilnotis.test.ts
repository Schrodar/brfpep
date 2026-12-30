import assert from "node:assert/strict";
import { test } from "node:test";
import { farLata, nyttBesok, omKontakten, ringlistaSchema } from "./mobilnotis";

const MIN = 60_000;
const BREV = Date.UTC(2026, 11, 20, 9);

test("ett besök ringer en gång, hur många gånger de än klickar", () => {
  const forsta = BREV + 60 * MIN;
  assert.equal(nyttBesok([forsta], [BREV]), 1);
  assert.equal(nyttBesok([forsta, forsta + MIN], [BREV]), null);
  assert.equal(nyttBesok([forsta, forsta + 20 * MIN, forsta + 30 * MIN], [BREV]), null);
});

test("nästa besök ringer igen, en halvtimme efter det förra började", () => {
  const forsta = BREV + 60 * MIN;
  assert.equal(nyttBesok([forsta, forsta + 20 * MIN, forsta + 31 * MIN], [BREV]), 2);
});

test("ett klick strax efter brevet ringer inte, men nästa klick gör det", () => {
  assert.equal(nyttBesok([BREV + 5_000], [BREV]), null);
  assert.equal(nyttBesok([BREV + 2 * MIN], [BREV]), null);
  assert.equal(nyttBesok([BREV + 5_000, BREV + 10 * MIN], [BREV]), 1);
  assert.equal(nyttBesok([BREV + 5_000, BREV + 10 * MIN, BREV + 11 * MIN], [BREV]), null);
  // Mejlserverns klick räknas inte heller som ett tidigare besök.
  assert.equal(nyttBesok([BREV + 5_000, BREV + 90 * MIN], [BREV]), 1);
});

test("klient-bekräftat besök inom två minuter ringer direkt och aldrig två gånger", () => {
  // Öppning 15s efter brevet är tyst tills webbläsaren bekräftar 3s senare.
  assert.equal(nyttBesok([{ tid: BREV + 15_000 }], [BREV]), null);
  assert.equal(nyttBesok([{ tid: BREV + 15_000 }, { tid: BREV + 18_000, bekraftad: true }], [BREV]), 1);
  // Ett extra klick senare i samma besök ska inte ringa en gång till.
  assert.equal(
    nyttBesok([{ tid: BREV + 15_000 }, { tid: BREV + 18_000, bekraftad: true }, { tid: BREV + 10 * MIN }], [BREV]),
    null,
  );
  // Ett vanligt besök efter 60 min ringer direkt vid öppningen och inte igen vid klient-bekräftelsen.
  const sent = BREV + 60 * MIN;
  assert.equal(nyttBesok([{ tid: sent }], [BREV]), 1);
  assert.equal(nyttBesok([{ tid: sent }, { tid: sent + 3_000, bekraftad: true }], [BREV]), null);
});

test("alla breven räknas, inte bara det senaste", () => {
  const andra = BREV + 7 * 24 * 60 * MIN;
  assert.equal(nyttBesok([BREV + 60 * MIN, andra + MIN], [BREV, andra]), null);
  assert.equal(nyttBesok([BREV + MIN, andra + 60 * MIN], [BREV, andra]), 1);
});

test("tiderna är svenska, både sommar och vinter", () => {
  assert.ok(farLata(new Date("2026-12-27T07:00:00Z"), "08:00", "21:00"));
  assert.ok(!farLata(new Date("2026-12-27T06:59:00Z"), "08:00", "21:00"));
  assert.ok(!farLata(new Date("2026-12-27T20:00:00Z"), "08:00", "21:00"));
  assert.ok(farLata(new Date("2026-07-01T06:00:00Z")));
  assert.ok(!farLata(new Date("2026-07-01T19:00:00Z")));
});

test("numret i kontaktformuläret går före kortets", () => {
  const kort = { namn: "Brf Eken", knappar: [{ text: "Ring 08-123 45 67", href: "tel:081234567" }] };
  const uppgifter = { namn: "Test Testsson", epost: "test@example.com", telefon: "070-000 00 00", meddelande: "Ring gärna." };
  assert.deepEqual(omKontakten({ namn: "Eken", uppgifter }, kort), {
    rubrik: "Brf Eken skrev i kontaktformuläret",
    text: "Test Testsson · 070-000 00 00: Ring gärna.",
    knappar: [
      { text: "Ring 070-000 00 00", href: "tel:0700000000" },
      { text: "Mejla test@example.com", href: "mailto:test@example.com" },
    ],
  });
  assert.equal(omKontakten({ namn: null, uppgifter: { ...uppgifter, telefon: "" } }, kort).knappar[0].href, "tel:081234567");
  assert.equal(omKontakten({ namn: null, uppgifter }, null).rubrik, "Test Testsson skrev i kontaktformuläret");
});

test("ringlistan kontrolleras", () => {
  const kort = { namn: "Brf Eken", text: "", knappar: [], mejlat: ["2026-12-20T09:00:00Z"], tyst_till: null };
  const lista = { pa: true, fran: "08:00", till: "21:00", kort: { ["a".repeat(32)]: kort } };
  assert.ok(ringlistaSchema.safeParse(lista).success);
  assert.ok(!ringlistaSchema.safeParse({ ...lista, fran: "8" }).success);
  assert.ok(!ringlistaSchema.safeParse({ ...lista, kort: { kort } }).success);
  const farlig = { ...kort, knappar: [{ text: "Ring", href: "javascript:alert(1)" }] };
  assert.ok(!ringlistaSchema.safeParse({ ...lista, kort: { ["a".repeat(32)]: farlig } }).success);
});
