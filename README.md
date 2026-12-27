> **BRF-sajt för Brf Pep** – kopia av [BrfStart](https://github.com/Schrodar/BrfStart), publiceras
> med Coolify på egen VPS (HostUp) och `ASSOCIATION_SLUG=brf-pep` – se [Drift](#drift-coolify-på-egen-vps).
> Brf Pep är demon och har en **egen databas** (Postgres i Coolify), se
> [Demons databas](#demons-databas). Schemat ägs ändå av BrfStart: kör aldrig
> `prisma db push` eller `prisma migrate` mot den delade Supabase-databasen härifrån –
> bara `npm run demo:db:push`, som vägrar köra mot Supabase.

# Generisk BRF-sida

Boilerplate för bostadsrättsföreningars hemsidor. Forka repot, byt föreningens
uppgifter och färger, och du har en färdig sida med publik information,
medlemsområde och adminpanel där styrelsen sköter allt innehåll själv.

> **Status:** Databas (**Supabase Postgres via Prisma**) och inloggning
> (**Supabase Auth**) är inkopplade, och filer (foton, planritningar, dokument)
> ligger i **Supabase Storage**. Kvar: e-post loggas till konsolen (byts mot
> Resend). Se [Backend-status](#backend-status).

## Teknik

- **Next.js 16** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Prisma** mot **Supabase Postgres**
- **Supabase Auth** (@supabase/ssr) för inloggning
- **Zod** för formulärvalidering
- Server Actions för all datamutering
- **Supabase Storage** för lägenhetsfoton (publik) samt planritningar och
  föreningsdokument (privata, nås via signerade URL:er)
- **Multi-tenant**: delad databas, en deploy per förening (se nedan)
- E-post (Resend) kopplas in i nästa steg

## Kom igång

```bash
npm install
```

Skapa `.env` (databas + vilken förening deployen gäller – se [Multi-tenant](#multi-tenant)):

```bash
DATABASE_URL="postgresql://…pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://…pooler.supabase.com:5432/postgres"
ASSOCIATION_SLUG="brf-min-forening"
```

Skapa `.env.local` med Supabase Auth-nycklarna (**Settings → API**):

```bash
NEXT_PUBLIC_SUPABASE_URL="https://<ref>.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="sb_publishable_…"   # publik
SUPABASE_SERVICE_ROLE_KEY="sb_secret_…"            # hemlig, endast server
```

Sätt upp buckets, tabeller och föreningen (med demoinnehåll), starta sedan:

```bash
npm run storage:setup   # Storage-buckets (en gång per projekt)
npm run db:push         # skapar tabellerna
npm run db:seed         # skapar föreningen (ASSOCIATION_SLUG) + demoinnehåll
npm run dev
```

Öppna http://localhost:3000.

> **Windows-tips:** stoppa dev-servern innan `npm run build`/`prisma generate` –
> annars låser den Prismas query-engine (`EPERM`-fel).

### Konton och inloggning

Inloggning sker med **Supabase Auth** (e-post + lösenord). Nya boende registrerar
sig via **Registrera** och får status "väntar på godkännande" tills styrelsen
godkänner dem under **Admin → Styrelse → Användare & behörigheter**. Registreringen skapar auth-användaren
via Supabase Admin-API med bekräftad e-post – ingen e-postbekräftelse behövs
eftersom styrelsens godkännande är grinden.

Kontona är gemensamma för alla föreningar, och e-posten bekräftas inte. Därför
gäller två regler vid registrering:

- Finns e-postadressen redan i föreningen skapas inget konto.
- Har adressen redan ett konto (t.ex. hos en annan förening) kopplas den nya
  medlemmen bara till kontot om den som registrerar sig skriver in kontots
  lösenord. Annars kunde någon skapa ett konto i en annans namn i förväg och
  sedan logga in som hen.

Admin-rollen kräver dessutom status "godkänd".

**Skapa den första administratören** – bjud in hen från JnM-panelen, eller kör:

```bash
npm run admin:invite -- brf-min-forening din@epost.se https://min-forening.se "Ditt Namn"
```

Skriptet skriver ut en engångslänk till föreningens `/aktivera`. Där väljer
personen sitt lösenord, och först då skapas kontot och admin-raden.

> Obs: seed-datans medlemmar (t.ex. `boende@example.se`) är enbart visningsdata –
> för att logga in krävs ett riktigt konto i Supabase Auth.

## Multi-tenant

Flera föreningar delar **samma databas** men har **helt isolerad data**. Modellen
är **en deploy per förening**: varje deploy har egen domän och egen branding
(logotyp och färger), men samma `DATABASE_URL`. `ASSOCIATION_SLUG` i `.env` avgör
vilken förening deployen gäller. Föreningens namn, adress och kontaktuppgifter
ligger på föreningsraden i databasen och redigeras av styrelsen i adminpanelen.

Isoleringen sköts centralt av `src/lib/tenant.ts`: `getTenantDb()` ger en
Prisma-klient som **automatiskt filtrerar alla läsningar på `associationId`** (och
sätter det vid skrivning). Sidor, komponenter och actions är omedvetna om tenancy.

Lägg till en ny förening (ny deploy):

```bash
npm run association:create -- <slug> "<Föreningens namn>"   # skapa tenant-raden
# sätt ASSOCIATION_SLUG=<slug> i den deployens .env
npm run admin:invite -- <slug> <admin-epost> <sajtens-adress>  # bjud in styrelse-admin
```

## Drift (Coolify på egen VPS)

Varje förening är en egen applikation i Coolify, byggd från repot med
[`Dockerfile`](Dockerfile) (build pack: Dockerfile, port 3000). Imagen kör
Next.js fristående server (`output: "standalone"`).

Miljövariabler per förening (se `.env.example`):

| Variabel | Vid bygget | Vid körning |
|---|:---:|:---:|
| `DATABASE_URL` | ✓ | ✓ |
| `ASSOCIATION_SLUG` | ✓ | ✓ |
| `NEXT_PUBLIC_SITE_URL` | ✓ | ✓ |
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✓ | ✓ |
| `NEXT_PUBLIC_HERO_VIDEO` (valfri) | ✓ | |
| `SUPABASE_SERVICE_ROLE_KEY` | | ✓ |
| `ADMIN_NOTIFICATION_EMAIL`, `RESEND_API_KEY`, `EMAIL_FROM` | | ✓ |

"Vid bygget" = markera som *Build Variable* i Coolify. De publika sidorna
förrenderas med föreningens data, så bygget läser databasen, och `NEXT_PUBLIC_*`
bakas in i klientkoden – ändras de krävs ett nytt bygge, inte bara omstart.
`DIRECT_URL` behövs bara när migreringar körs (lokalt), inte i Coolify.

Heron för Brf Pep är en bildkarusell (`hero.carousel` i `siteConfig.ts`, bilderna
`public/images/hero-*.webp`). Startbilden `hero-hoghus.webp` laddas med sidan, de andra
en i taget efteråt; byten med övertoning, ingen zoom.
Filmen ligger kvar i repot (`public/videos/hero.mp4`, 2,5 MB) men är
bortkommenterad i `siteConfig.ts`; slås den på igen ska bilden vara filmens
första ruta (`public/images/hero-poster.webp`).

Servern har 2 vCPU/4 GB: ställ Coolify på **ett bygge i taget** (Servers →
localhost → Advanced → Concurrent builds = 1). Dockerfilen sätter ett minnestak
för bygget; sätt gärna även ett minnestak per container (ca 350 MB) under
applikationens *Resource Limits*.

### Demons databas

Brf Pep (demon) läser inte kundernas delade Supabase-databas. Den har en egen liten
Postgres i Coolify, fylld från fixturen `demo/data.json`, och PDF:erna ligger som
statiska filer i `public/demofiler/`. Demon behöver varken Supabase Auth ("Logga in"
öppnar visningsläget) eller Supabase Storage.

| Variabel (demon) | Vid bygget | Vid körning |
|---|:---:|:---:|
| `DATABASE_URL` – demons Postgres (intern adress i Coolify) | ✓ | ✓ |
| `DEMO_FILER=statiska` – filerna från `public/demofiler/` | ✓ | ✓ |
| `NEXT_PUBLIC_SUPABASE_URL`, `…_ANON_KEY` – bara för att bygga inloggningsklienten | ✓ | ✓ |

`SUPABASE_SERVICE_ROLE_KEY` och `DIRECT_URL` behövs inte i demon. Kommer bygget inte
åt databasens interna adress, använd den publicerade porten för bygget och håll
porten stängd utåt i brandväggen.

**Skripten** (`scripts/demo-*.ts`):

- `npm run demo:export` läser demoföreningen ur den delade databasen
  (`DELAD_DATABASE_URL`) till `demo/data.json` och `public/demofiler/`. E-post till
  medlemmar, inbjudna och felanmälare byts mot `…@brfpep.example`. `demo/` ligger i
  `.gitignore` – repot är publikt och fixturen innehåller namn – så spara en
  säkerhetskopia av den. Filerna i `public/demofiler/` committas, de behövs i bygget.
- `npm run demo:db:push` lägger schemat i demodatabasen (`DATABASE_URL`). Kör det
  efter varje schemaändring som förs över från BrfStart.
- `npm run demo:import` fyller en tom demodatabas från fixturen.
  `npm run demo:import -- --aterstall` ersätter demons rader, så att demon blir som
  i fixturen igen.

Push och import vägrar köra om `DATABASE_URL` pekar på Supabase, så att kundernas
databas aldrig kan skrivas över. Demodata (till exempel leverantörer och möten) läggs
in i fixturen eller direkt i demodatabasen – aldrig i den delade databasen.

Den 25 november 2026 fylldes fixturen med en vanlig månad: åtta felanmälningar med historik,
leverantörer i kategorierna, fem nyheter (ett utkast), en annons att godkänna och en publicerad,
en supportlogg utan testposter och dokumenttitlar utan demonamnet. Kopian av fixturen före
ändringen ligger i `demo/data.fore-2026-11-25.json`. Samma ändringar finns som SQL i
`demo/fyll-pa-2026-11-25.sql`, för demons Postgres i Coolify (`psql -U postgres -d postgres`).
Filen har fasta id:n och går att köra flera gånger.

## Demoläge (säljdemo)

Brf Pep är en demoförening. Med `DEMO_MODE=true` blir sajten en personlig demo för
säljbreven som skickas från webcrawlern (JnM Creative studio).

**Så fungerar det:**

1. Säljbrevets länk går till `https://<demo>/?f=<föreningens namn>&s=<signatur>`.
   Signaturen är HMAC-SHA256 (hex, de första 32 tecknen) av namnet, med hemligheten
   `DEMO_LINK_SECRET` – samma hemlighet som i webcrawlerns `.env`.
   Länken har också föreningens uppgifter ur webcrawlerns register: `a` (gatuadress), `pn`
   (postnummer), `o` (ort) och `n` (organisationsnummer), med en egen signatur `t` över namnet
   och uppgifterna (`faktatext` i `src/lib/demo.ts`, samma som `mejl.faktatext` i webcrawlern).
   Adressen följer bara med när den är föreningens egen, aldrig en c/o-, box- eller
   förvaltaradress. Namnets signatur `s` är densamma med och utan uppgifter.
2. Proxyn (`src/proxy.ts`) skriver om länken till routen `src/app/api/demo-lank`, som
   kontrollerar signaturen på servern (`src/lib/demo.ts`). Stämmer den sätts cookien
   `demo_forening` (30 dagar), öppningen noteras (se nedan) och besökaren skickas vidare
   till `/` utan parametrar. En felaktig eller påhittad länk ger vanlig demo – ingen kan få
   sajten att visa godtycklig text. Uppgifterna hamnar i cookien `demo_fakta` bara när `t`
   stämmer; annars tas en tidigare länks uppgifter bort.
3. Webbläsaren läser cookierna (`useDemoForening`, `useDemoFakta`): startsidan hälsar
   "Välkommen till {förening}" med föreningens ort, namnet visas i sidhuvudet, och sidfoten,
   menyn och För mäklare visar föreningens adress och organisationsnummer
   (`src/components/demo/demo-fakta.tsx`). Utan uppgifter i länken visas inga alls –
   aldrig demoföreningens med föreningens namn. Sidorna förblir statiska.
   - **Demoföreningens namn syns aldrig** för den som har en personlig länk, inte ens medan
     sidan laddas: ett litet skript först i `<body>` (`demoSkript`) byter fliktiteln och
     sätter `data-demo-personlig` på `<html>`, och `globals.css` döljer demoföreningens
     texter (`data-demo-standard`) tills React bytt in föreningens egna.
   - **Länkförhandsvisningar:** en chattapp eller ett annat program som hämtar länken får en
     liten sida med föreningens namn i titeln (`forhandsvisning` i routen), i stället för
     startsidan med demoföreningens namn. En människa skickas vidare som vanligt.
4. Med `DEMO_MODE` påslaget får sidorna `noindex`, så att demon inte syns i sökmotorer.

**Vilka som tittat (händelseloggen):** demon noterar när en personlig länk öppnas och när
kontaktformuläret skickas, så att webcrawlerns Kunder kan visa vilka föreningar som tittat
och hur de nås (`src/lib/demo-handelser.ts`).

- En öppning sparar föreningens namn, länkens signatur och tiden – ingen IP-adress,
  webbläsare eller sidvisning. Kontaktformuläret sparar fälten och, via den httpOnly-cookien
  `demo_lank` som länken sätter, vilken förenings länk besökaren kom från.
- Länkskannare i mejlservrar, förhandsvisningar i chattappar och HEAD-förfrågningar märks
  som robot och räknas inte som en förening som tittat. Länkar med `prov=1` – webcrawlerns
  förhandsvisningar och testmejl – noteras inte alls.
- Händelserna ligger i `jnm.demohandelser` i demons egen Postgres, i ett eget schema utanför
  Prisma-schemat. Varken schemat från BrfStart, `demo:db:push` eller `demo:import` rör
  tabellen, och den skapas första gången den behövs. Händelser äldre än ett år tas bort.
- Svarar inte databasen väntar länken högst två sekunder och fungerar ändå.
- Webcrawlern hämtar med `GET /api/demo-handelser?efter=<id>` och `Authorization: Bearer
  <nyckel>`. Nyckeln härleds ur `DEMO_LINK_SECRET` (`apiNyckel`), så ingen ny hemlighet
  behövs. Utan `DEMO_MODE` eller hemlighet svarar routen 404.

**Notisen i säljarens mobil:** när någon öppnar sin personliga länk eller skickar
kontaktformuläret kan demon skicka en webbnotis till säljarens mobil, med föreningen och numret
att ringa (`src/lib/mobilnotis.ts`). Webcrawlern ringer själv bara när datorn är på.

- **Mobilen kopplas** på sidan `/mobil` med en engångskod från webcrawlern (sex siffror, tio
  minuter, fem försök). På iPhone måste sidan ligga på hemskärmen. Sidan är inte länkad någonstans,
  och bara den registrerar `public/mobil-sw.js`, så demons besökare märker inget av den.
- **Ringlistan** kommer från webcrawlern: ett kort per förening, efter länkens signatur, med
  raderna i notisen, ringknappen och när breven gick. Demon avgör när det ringer, med samma
  regler som `notiser.py` i webcrawlern. Ändras reglerna på ett ställe ska de ändras på båda.
- **Lagringen:** `jnm.mobiler`, `jnm.ringlista` och `jnm.mobilkod`, bredvid händelseloggen, skapas
  när de behövs. Ringlistan har föreningarnas nummer. Den sparas bara medan en mobil är kopplad,
  och högst 90 dagar efter att webcrawlern senast lämnade den.
- **Utskicket** (`src/lib/webbpush.ts`) följer Web Push (RFC 8030, 8291 och 8292) utan extra paket.
  Innehållet är krypterat till mobilen, så Google och Apple kan inte läsa det. Nyckelparet härleds
  ur `DEMO_LINK_SECRET`, så ingen ny miljövariabel behövs. Byts hemligheten måste mobilerna kopplas
  om. Servern anropar bara webbläsarnas egna pushtjänster. Notisen skickas efter svaret (`after`),
  så besökaren väntar inte på den. Går den inte fram prövas den igen efter 2 och 10 sekunder.
- **En mobil som pushtjänsten inte känner till** (404 eller 410) räknas bort, och appen visar att
  den måste kopplas igen. Det gäller inte de första tio minuterna: Google kan svara så strax efter
  kopplingen.
- **API:** `/api/demo-mobil` är webcrawlerns, med samma nyckel som ovan: `GET` mobilerna, `PUT`
  ringlistan, `POST {"gor": "kod" | "prova"}` och `DELETE ?id=`. `/api/demo-mobil/telefon` är
  mobilens egen.

**Miljövariabler i Coolify** (utöver tabellen ovan):

| Variabel | Vid bygget | Vid körning |
|---|:---:|:---:|
| `DEMO_MODE=true` | ✓ (för `noindex`) | ✓ (för demolänkarna) |
| `DEMO_LINK_SECRET` | | ✓ |
| `DEMO_KONTAKT_TELEFON` – numret i Boka en visning (valfritt) | ✓ | ✓ |

**Mejlbilder:** säljbrevets produktbilder ligger i `public/mejl/` (`hemsida.jpg`,
`tavla.jpg`) och nås på `https://<demo>/mejl/…`. De tas fram i webcrawlern med
`mejl/bildkallor/fota.py` och kopieras hit. I webcrawlerns Inställningar anges
`https://<demo>/mejl/` som adress till mejlbilderna.

**Tavlan i demon:** skapa en skärm under Admin → Tavlor på demon och ange dess adress
(`/tavla/<token>`) som "Länk till tavlan i demon" i webcrawlerns Inställningar. Det är
innehåll i demoföreningen, ingen kod.

**Demorutan** (`demo-banderoll.tsx`) syns för den som har en personlig länk, först när
välkomstrutan är besvarad. På mobilen är den en låg list längst ned, så att startsidans rubrik
syns, och på större skärmar ett kort nere till höger. Båda har Guidad visning och Boka en
visning; visningens egen knapp göms medan rutan finns, och på större skärmar visas
visningens notiser ovanför kortet. På mobil och surfplatta lämnar startsidans hero plats åt
rutan, så att den inte täcker rubriken eller knapparna (`globals.css`). Boka en visning
öppnar kontaktformuläret.

**Visningsläge för adminpanelen:** demokortet har länken "Prova styrelsens adminpanel"
(`/admin/demo`). Den sätter cookien `demo_admin` (ett dygn) och öppnar adminpanelen utan
inloggning, med en banner om att inget sparas. Varje sparning stoppas i `requireAdmin()`
innan actionen gjort något – även borttagning av inloggningskonton och uppladdningar – och
tenant-klienten vägrar dessutom alla skrivningar under en sådan request. Besökaren får
beskedet "Det här är en demo" (`admin/error.tsx`). `/admin/demo?avsluta` tar bort cookien.
Se `src/lib/demo-admin.ts`. Utan `DEMO_MODE` svarar `/admin/demo` 404.

**Guidad visning:** besökaren får en välkomstruta med en kapitelindelad rundtur
(`src/components/demo/guidad-visning/`) – även utan `DEMO_MODE`. Rundturen har fyra korta
kapitel, tio steg: hemsidan, styrelsens arbetsverktyg, försäljningen och "Vi sköter resten" –
hjälpen med medlemmarnas inloggning och nya ledamöter, och sist priset (`STANDARDPRIS` i
`kapitel.ts`, samma som i webcrawlerns inställning "Pris i brevet"; har demolänken ett eget
pris visas det i stället). Hemsidans tredje steg visar `/vanliga-fragor`, vars ämnen och svar
ligger i `src/config/faq.ts`. Hemsidans sista steg
visar `/ekonomi-och-dokument`: nyckeltalen, årsredovisningarna och stadgarna på en sida,
och att JnM uppdaterar nyckeltalen efter varje årsredovisning. Sidan finns för visningen och
ligger inte i menyn; `/ekonomi`, `/arsredovisningar` och `/stadgar` är som förut. Adminsidorna visas i
adminpanelens visningsläge, som bara finns i demoläget, så utan `DEMO_MODE` hoppar
visningen över dem. Demorutans knapp startar den (eller fortsätter där besökaren var). Utan
demorutan – stängd, eller utan personlig länk – ligger visningens egen knapp nere till höger,
borta från startsidans knappar, och öppnar kapitelmenyn. Kapitel och texter redigeras i
`kapitel.ts`; markerade element pekas ut med `data-tour="…"` på sidorna. Framsteget sparas
i webbläsaren (localStorage), separat per personlig demo.

**Boka en visning** – kontaktformuläret i avslutningen och i demorutan – visar numret i
`DEMO_KONTAKT_TELEFON` om det finns, och mejlar via Resend
(`src/app/api/demo-kontakt/route.ts`) till `DEMO_KONTAKT_EPOST`, annars info@byjnm.se.
Sätt `RESEND_API_KEY` och `DEMO_KONTAKT_FRAN` – en avsändaradress på en domän som är
verifierad i Resend, t.ex. demo@byjnm.se. Resend skickar bara från verifierade domäner,
så föreningens namn står som avsändarnamn och besökarens adress som svarsadress: ett svar
går direkt till föreningen. Föreningens namn fylls i från den personliga demolänken.
Utan nyckel skickas inget, och formuläret hänvisar till mejladressen. Tacket visas bara
när Resend svarar 200; vid utveckling (`npm run dev`) visar formuläret Resends felsvar. Lokalt syns visningen även med `npm run dev`; adminsidorna kräver
konfigurationen `dev-demo` i `.claude/launch.json` (DEMO_MODE=true på port 3010).

Demoläget ändrar inget i databasen eller schemat, och utan `DEMO_MODE` beter sig sajten
som förut – bortsett från den guidade visningen.

## Funktioner

**Publikt**

- Startsida, Om föreningen, Styrelse & valberedning
- Nyheter/Aktuellt
- Dokument (publika)
- För mäklare/köpare (föreningsfakta)
- Felanmälan (formulär → e-post till styrelsen)
- Kontakt, Integritetspolicy

**Medlemsområde** (inloggning krävs, konto måste vara godkänt)

- Interna dokument (t.ex. protokoll)
- Bokning av tvättstuga med tidspass och dubbelbokningsspärr

**Adminpanel** (endast styrelse) – styrelsen redigerar allt själv:

- Nyheter, dokument, styrelse/valberedning, föreningsfakta, sidtexter
- Hantera felanmälningar (status)
- Godkänna/hantera medlemmar
- Översikt över bokningar

## Anpassa för en ny förening

1. **Föreningsuppgifter:** namn, org.nr, adress, kontakt och förvaltare fylls i
   av styrelsen under Admin → Föreningsinfo → Namn och kontakt. Sajtens adress
   och logotypfiler ligger i [`src/config/siteConfig.ts`](src/config/siteConfig.ts),
   menyns struktur i [`src/config/site.ts`](src/config/site.ts).
2. **Färger & typsnitt:** [`src/app/globals.css`](src/app/globals.css) – byt
   `--color-brand-*` till föreningens profilfärg.
3. **Logotyp:** ersätt logotyperna i `public/images/` (se `siteConfig.logo`).
4. **Bakgrund i heron:** välj i `hero` överst i
   [`src/config/siteConfig.ts`](src/config/siteConfig.ts) genom att kommentera
   ut raden du inte vill använda:
   ```ts
   const hero: HeroBackground = {
     video: process.env.NEXT_PUBLIC_HERO_VIDEO, // film – går före bilden
     image: "/images/hero.webp",                 // bild – när ingen film används
   };
   ```
   Båda bortkommenterade ger den gröna bakgrunden (`brand-800`), som är
   grundsidans standard. Bilden läggs i `public/images/`. Filmen ligger inte i
   repot: lägg den i `public/videos/` eller på en CDN och peka ut den med
   `NEXT_PUBLIC_HERO_VIDEO` i deployens env (läses vid bygget). I brfpep ligger
   bilden helt still (ingen zoom, ingen toning), och toningen över bild och film följer
   `--color-brand-900`.

> **Sajtspecifikt – skriv inte över vid synk från BrfStart:** i kopiorna
> (brfdosa, brfpep) skiljer sig `README.md` (rubriken), `package.json` (namn,
> inga db-skript), `prisma/schema.prisma` (varningen), `src/config/siteConfig.ts`
> (heron), `public/images/hero*.webp`, `public/videos/hero.mp4` och `.gitignore`
> (filmen). För över allt annat som det är. I brfpep dessutom demons databas:
> `package.json` (skripten `demo:*`), `scripts/demo-*.ts`, `demo/`,
> `public/demofiler/` och `DEMO_FILER` i `src/lib/storage.ts` – för in BrfStarts
> ändringar i de filerna för hand.
5. **Startinnehåll:** ändra innehållet direkt i adminpanelen, eller redigera
   seed-datan i [`prisma/seed.ts`](prisma/seed.ts) och kör om `npm run db:seed`.

## Projektstruktur

```
src/
  app/
    (publika sidor)      page.tsx, om-foreningen, styrelse, nyheter, dokument,
                         for-maklare, felanmalan, kontakt, integritetspolicy
    logga-in, registrera Inloggning och självregistrering
    medlem/              Inloggat medlemsområde (skyddat)
    admin/               Adminpanel (skyddad, endast styrelse)
  components/
    ui/                  Återanvändbart UI-kit (Button, Card, Field, …)
    layout/              Sidhuvud, sidfot, delnavigation
  config/siteConfig.ts   Logotyp, hero, adress   config/site.ts  Navigation
  proxy.ts               Refreshar Supabase-sessionen på varje request
  lib/
    prisma.ts            Prisma-klient (singleton)
    supabase/            Supabase-klienter (server, client, admin, middleware)
    data/                DATALAGER – Prisma-anrop mot Supabase, mappat till types
    auth.ts              getCurrentUser + guards (Supabase Auth)
    email.ts             E-poststub. Byts mot Resend.
    types.ts             Domäntyper (datalagret mappar Prisma-rader hit)
prisma/
  schema.prisma          Datamodell (speglar src/lib/types.ts)
  seed.ts                Demoinnehåll (npm run db:seed)
scripts/
  invite-admin.ts        Bjuder in en styrelse-admin (npm run admin:invite)
```

## Backend-status

| Del       | Status                                                            |
| --------- | ----------------------------------------------------------------- |
| Databas   | ✅ Inkopplad – Supabase Postgres via Prisma (`src/lib/data/*`)     |
| Auth      | ✅ Inkopplad – Supabase Auth (`src/lib/auth.ts`, `src/lib/supabase/*`) |
| E-post    | ⏳ Konsol-stub i `src/lib/email.ts` – byts mot Resend              |
| Filer     | ✅ Inkopplad – Supabase Storage (`src/lib/storage.ts`), 3 buckets    |

Datalagret exponerar samma funktionssignaturer oavsett backend, så sidor och
komponenter påverkas inte när auth/e-post/lagring kopplas in.

## Skript

```bash
npm run dev        # utvecklingsserver
npm run build      # produktionsbygge (prisma generate + next build)
npm run start      # kör produktionsbygget
npm run lint       # ESLint
npm run typecheck  # TypeScript utan att bygga
npm test           # enhetstester (src/**/*.test.ts)
npm run db:push    # synka schema till databasen (utan migrationsfiler)
npm run db:migrate # skapa/apply migration (dev)
npm run db:seed    # seeda demoinnehåll
npm run db:studio  # Prisma Studio (bläddra i datan)
```
