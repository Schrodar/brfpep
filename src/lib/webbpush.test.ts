import assert from "node:assert/strict";
import { createPublicKey, verify } from "node:crypto";
import { test } from "node:test";
import { arPushtjanst, kryptera, publikNyckel, skicka, vapid } from "./webbpush";

const bytes = (text: string) => Buffer.from(text, "base64url");

/** Mobilen i exemplet i RFC 8291. */
const mottagare = {
  endpoint: "https://push.example.net/push/JzLQ3raZJfFBR0aqvOMsLrt54w4rJUsV",
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
};

test("krypteringen ger svaret i RFC 8291, avsnitt 5", () => {
  const fast = { salt: bytes("DGv6ra1nlYgDCS1FRnbzlw"), privat: bytes("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw") };
  assert.equal(
    kryptera("When I grow up, I want to be a watermelon", mottagare, fast).toString("base64url"),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

test("signaturen går att kontrollera med den publika nyckeln", () => {
  const nu = Date.UTC(2026, 11, 27, 12);
  const rubrik = vapid("https://fcm.googleapis.com/fcm/send/abc", "hemlig", "https://demo.example", nu);
  const [, text, signatur, publik] = rubrik.match(/^vapid t=([^.]+\.[^.]+)\.([^,]+), k=(.+)$/)!;
  assert.equal(publik, publikNyckel("hemlig"));
  const punkt = bytes(publik);
  const key = createPublicKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", x: punkt.subarray(1, 33).toString("base64url"), y: punkt.subarray(33).toString("base64url") },
  });
  assert.ok(verify("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }, bytes(signatur)));
  assert.deepEqual(JSON.parse(bytes(text.split(".")[1]).toString()), {
    aud: "https://fcm.googleapis.com",
    exp: nu / 1000 + 12 * 3600,
    sub: "https://demo.example",
  });
});

test("ett fel som kan gå över prövas igen, också när mobilen är så ny att Google inte känner till den", async (t) => {
  const pauser: number[] = [];
  t.mock.method(globalThis, "setTimeout", (vidare: () => void, ms: number) => {
    pauser.push(ms);
    vidare();
  });
  // Pushtjänstens svar i tur och ordning. 0 är ett nätverksfel.
  const skickaMed = async (...svaren: number[]) => {
    pauser.length = 0;
    t.mock.method(globalThis, "fetch", async () => {
      const status = svaren.shift();
      if (!status) throw new TypeError("fetch failed");
      return new Response("", { status });
    });
    const svar = await skicka("{}", mottagare, { hemlighet: "hemlig", avsandare: "https://demo.example" });
    return { ...svar, pauser: [...pauser] };
  };
  const langre = "Mobilen tar inte emot notiser längre. Koppla den igen.";
  assert.deepEqual(await skickaMed(201), { borta: false, fel: "", pauser: [] });
  assert.deepEqual(await skickaMed(410, 410, 201), { borta: false, fel: "", pauser: [2000, 10000] });
  assert.deepEqual(await skickaMed(503, 0, 201), { borta: false, fel: "", pauser: [2000, 10000] });
  assert.deepEqual(await skickaMed(410, 404, 410), { borta: true, fel: langre, pauser: [2000, 10000] });
  assert.deepEqual(await skickaMed(403), { borta: false, fel: "Pushtjänsten svarade 403.", pauser: [] });
  // Nätet dog vid det sista försöket: då vet vi inte om mobilen är borta.
  assert.deepEqual(await skickaMed(410, 410, 0), {
    borta: false,
    fel: "Pushtjänsten gick inte att nå (TypeError).",
    pauser: [2000, 10000],
  });
});

test("servern anropar bara webbläsarnas pushtjänster", () => {
  for (const adress of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://web.push.apple.com/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://db5p.notify.windows.com/w/?token=abc",
  ]) {
    assert.ok(arPushtjanst(adress), adress);
  }
  for (const adress of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://fcm.googleapis.com.example.net/abc",
    "https://push.apple.com.evil.example/abc",
    "https://127.0.0.1/abc",
    "inte en adress",
  ]) {
    assert.ok(!arPushtjanst(adress), adress);
  }
});
