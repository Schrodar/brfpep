/**
 * =============================================================================
 * VANLIGA FRÅGOR – ämnena och svaren på /vanliga-fragor
 * =============================================================================
 * Texterna är exempel för demoföreningen och ändras här, inte i admin. De
 * stämmer med föreningens uppgifter i databasen (demo/data.json).
 *
 * Skriv "föreningen" och aldrig demoföreningens namn: den som kommit via en
 * personlig demolänk ska se sin egen förening.
 */

export interface FaqLink {
  href: string;
  label: string;
}

export interface FaqQuestion {
  question: string;
  answer: string;
  /** Vägen vidare, t.ex. till felanmälan. */
  link?: FaqLink;
}

export interface FaqTopic {
  id: string;
  title: string;
  /** Raden under rubriken i rutan. */
  summary: string;
  questions: FaqQuestion[];
}

const FELANMALAN: FaqLink = { href: "/felanmalan", label: "Gör en felanmälan" };
const KONTAKT: FaqLink = { href: "/kontakt", label: "Kontakta styrelsen" };

export const faqTopics: FaqTopic[] = [
  {
    id: "tvattstuga",
    title: "Tvättstuga",
    summary: "Hur du bokar, vilka tider som gäller och hur vi håller ordning tillsammans.",
    questions: [
      {
        question: "Hur bokar jag en tvättid?",
        answer:
          "Du bokar på tavlan utanför tvättstugan i hus 45. Sätt din bokningscylinder på den dag och tid du vill ha. Varje lägenhet kan ha en bokad tid åt gången.",
      },
      {
        question: "Vilka tider kan jag tvätta?",
        answer:
          "Tvättstugan är öppen alla dagar klockan 7–22. Har den som bokat inte börjat inom 30 minuter får någon annan ta över tiden.",
      },
      {
        question: "Vad gäller när jag är klar?",
        answer:
          "Töm maskinerna, rensa luddfiltret i torktumlaren, torka av bänkarna och sopa golvet. Då är det trevligt för nästa som kommer.",
      },
      {
        question: "Vad gör jag om en maskin är trasig?",
        answer: "Sätt en lapp på maskinen och gör en felanmälan, så kontaktar vi servicefirman.",
        link: FELANMALAN,
      },
    ],
  },
  {
    id: "sopor",
    title: "Sopor & grovsopor",
    summary: "Sortering, soprummet och grovsopor",
    questions: [
      {
        question: "Var slänger jag soporna?",
        answer:
          "I soprummet i hus 43. Där finns kärl för restavfall, matavfall och förpackningar. Knyt ihop påsarna och ställ inget på golvet.",
      },
      {
        question: "Var gör jag av grovsopor?",
        answer:
          "Föreningen har inget grovsoprum än, men planerar för ett. Lämna möbler, elektronik och byggavfall på kommunens återvinningscentral så länge.",
      },
    ],
  },
  {
    id: "parkering",
    title: "Parkering & laddplatser",
    summary: "P-platser och laddplatser för elbil",
    questions: [
      {
        question: "Hur hyr jag en parkeringsplats?",
        answer:
          "Föreningen har 40 platser som hyrs ut till boende. Skriv till styrelsen med ditt namn och lägenhetsnummer, så får du en plats eller ställs i kö.",
        link: KONTAKT,
      },
      {
        question: "Kan jag ladda elbilen?",
        answer:
          "Ja, flera av platserna har laddbox. Skriv i din ansökan att du vill ha en plats med laddning. Du betalar för den el du använder.",
      },
      {
        question: "Får jag hyra ut min plats till någon annan?",
        answer: "Nej. Behöver du inte platsen längre säger du upp den, så går den till nästa i kön.",
      },
    ],
  },
  {
    id: "gard",
    title: "Gården",
    summary: "Planteringar, städdagar och trädgårdsgruppen",
    questions: [
      {
        question: "Får jag använda gården för kalas?",
        answer:
          "Ja, gården är till för alla boende. Säg gärna till grannarna i förväg, ta hand om skräpet och håll ljudet nere efter klockan 22.",
      },
      {
        question: "När är det städdag?",
        answer: "Vi har en städdag på våren och en på hösten. Datumen kommer under Nyheter.",
        link: { href: "/nyheter", label: "Läs nyheterna" },
      },
      {
        question: "Hur går jag med i trädgårdsgruppen?",
        answer:
          "Hör av dig till styrelsen. Gruppen tar hand om planteringarna och alla är välkomna, även utan gröna fingrar.",
        link: KONTAKT,
      },
    ],
  },
  {
    id: "forrad",
    title: "Förråd & cyklar",
    summary: "Lägenhetsförråd, cykelrum och barnvagnar",
    questions: [
      {
        question: "Vad får jag ha i mitt förråd?",
        answer:
          "Vanliga saker går bra, men inget brandfarligt som bensin eller gasol. Gångarna utanför ska vara tomma. Sätt dit ett eget hänglås.",
      },
      {
        question: "Var ställer jag cykeln?",
        answer:
          "I cykelrummen eller i cykelställen på gården. Märk cykeln med namn och lägenhetsnummer, så blir den inte bortplockad när vi rensar.",
      },
      {
        question: "Kan barnvagnen stå i trapphuset?",
        answer:
          "Nej, trapphuset är utrymningsväg och måste hållas fritt. Ställ barnvagnen i cykelrummet eller i din lägenhet.",
      },
    ],
  },
  {
    id: "bredband",
    title: "Bredband & TV",
    summary: "Vad som ingår i avgiften och vad du beställer själv",
    questions: [
      {
        question: "Ingår tv och bredband i avgiften?",
        answer:
          "Kabel-tv med basutbudet ingår i årsavgiften. Bredband betalar du separat, utöver avgiften.",
      },
      {
        question: "Vad gör jag om det inte fungerar?",
        answer:
          "Starta om din router och kontakta sedan din operatör. Gäller felet flera lägenheter i huset vill vi gärna ha en felanmälan.",
        link: FELANMALAN,
      },
    ],
  },
  {
    id: "portkod",
    title: "Portkod & nycklar",
    summary: "Koden till porten, extra nycklar och namnskylten",
    questions: [
      {
        question: "Hur får jag reda på portkoden?",
        answer:
          "Fråga styrelsen. Koden byts ibland och skrivs aldrig ut här på hemsidan. Ge den bara till personer du litar på.",
        link: KONTAKT,
      },
      {
        question: "Hur beställer jag en extra nyckel?",
        answer:
          "Skriv till styrelsen med ditt namn och lägenhetsnummer. Du betalar själv för nyckeln.",
      },
      {
        question: "Hur ändrar jag namnet på dörren?",
        answer: "Skriv till styrelsen hur det ska stå, så byter vi skylten på dörren och i entrén.",
      },
    ],
  },
  {
    id: "andrahand",
    title: "Andrahands\u00aduthyrning",
    summary: "Så ansöker du",
    questions: [
      {
        question: "Får jag hyra ut min lägenhet i andra hand?",
        answer:
          "Ja, om styrelsen har godkänt det först. Det gäller även om du hyr ut till en släkting eller bara för en kortare tid.",
      },
      {
        question: "Hur ansöker jag?",
        answer:
          "Skriv till styrelsen i god tid. Berätta varför du vill hyra ut, hur länge och vem som ska bo där.",
        link: KONTAKT,
      },
      {
        question: "Vem ansvarar för lägenheten?",
        answer:
          "Det gör du. Du betalar avgiften som vanligt och ansvarar för att den som hyr följer föreningens regler.",
      },
    ],
  },
  {
    id: "stamma",
    title: "Föreningsstämma",
    summary: "Årsstämman, motioner och hur du röstar",
    questions: [
      {
        question: "Vad är en föreningsstämma?",
        answer:
          "Det är föreningens årsmöte. Där går vi igenom årsredovisningen och medlemmarna väljer styrelse. Kallelsen kommer i förväg till alla medlemmar.",
      },
      {
        question: "Hur lämnar jag en motion?",
        answer:
          "Skriv ner ditt förslag och skicka det till styrelsen. I stadgarna står när det senast ska vara inne.",
        link: { href: "/stadgar", label: "Läs stadgarna" },
      },
      {
        question: "Hur röstar jag?",
        answer:
          "Varje lägenhet har en röst, även om ni är flera som äger den. Kan du inte komma kan du ge någon annan en skriftlig fullmakt. I stadgarna står vem som får vara ombud.",
      },
    ],
  },
];

/**
 * Numren i rutan "Akut fel" när föreningen inte har fyllt i egna under
 * Felanmälningar i admin. Påhittade exempel ur PTS serie för fiktiv användning
 * (070-174 06 05–99). Förvaltarens är vaktmästarens på kontaktsidan
 * (demo-leverantorer.tsx).
 */
export const faqEmergencyExamples = {
  caretakerPhone: "070-174 06 42",
  emergencyPhone: "070-174 06 63",
};
