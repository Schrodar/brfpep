/*
 * Visar notisen på mobilen när någon öppnar demon. src/lib/mobilnotis.ts skickar den, och sidan /mobil
 * registrerar den här filen med räckvidden /mobil, så att demons vanliga besökare aldrig får den.
 *
 * En webbnotis låter bara en gång. För att det ska ringa visas den på nytt några gånger, tills någon har
 * tryckt på den eller svept bort den. Varje gång får den en ny tagg och den förra stängs, eftersom iPhone
 * inte låter en notis med samma tagg höras igen.
 */
const GANGER = 4;
const VAR_MS = 6000;
/** Har mobilen varit avstängd kommer notisen sent. Då har de slutat titta, och den kommer utan ljud. */
const FARSK_MS = 15 * 60 * 1000;
/** Notiserna som sidan /mobil listar. Samma namn står i src/app/mobil/mobilnotiser.tsx. */
const SPARADE = "demobesok";
const STORSTA_ANTAL = 20;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const notis = event.data.json();
  event.waitUntil(Promise.allSettled([ring(notis), spara(notis)]));
});

self.addEventListener("notificationclick", (event) => {
  event.waitUntil(
    (async () => {
      const sidor = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const oppen = sidor.find((sida) => new URL(sida.url).pathname === "/mobil");
      await (oppen ? oppen.focus() : self.clients.openWindow("/mobil"));
      stang(await visade(event.notification.data.id));
    })(),
  );
  event.notification.close();
});

async function ring({ id, rubrik, text, tid, tyst }) {
  const utanLjud = tyst || Date.now() - tid > FARSK_MS;
  for (let gang = 1; gang <= (utanLjud ? 1 : GANGER); gang++) {
    if (gang > 1) await new Promise((vidare) => setTimeout(vidare, VAR_MS));
    const kvar = await visade(id);
    if (gang > 1 && kvar.length === 0) return;
    await self.registration.showNotification(rubrik, {
      body: text,
      tag: `${id}-${gang}`,
      icon: "/mobil/ikon-192.png",
      badge: "/mobil/klocka.png",
      lang: "sv",
      silent: utanLjud,
      requireInteraction: true,
      timestamp: tid,
      data: { id },
    });
    stang(kvar);
  }
}

async function visade(id) {
  const alla = await self.registration.getNotifications();
  return alla.filter((notis) => notis.data?.id === id);
}

function stang(notiser) {
  for (const notis of notiser) notis.close();
}

/** Sparar notisen till sidans lista. Provnotisen har inget nummer och behövs inte där. */
async function spara(notis) {
  if (notis.id.startsWith("prov-")) return;
  const cache = await caches.open(SPARADE);
  await cache.put(`/mobil/notis/${notis.id}`, new Response(JSON.stringify(notis)));
  const alla = await cache.keys();
  await Promise.all(alla.slice(0, -STORSTA_ANTAL).map((aldst) => cache.delete(aldst)));
  const sidor = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const sida of sidor) sida.postMessage("ny notis");
}
