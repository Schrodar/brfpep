import type { Metadata } from "next";
import Link from "next/link";
import { faqEmergencyExamples, faqTopics } from "@/config/faq";
import { PhoneLink } from "@/components/association";
import { FaqTopics } from "@/components/faq/faq-topics";
import { GuestOnly } from "@/components/guest-only";
import { Container, PageIntro, Section } from "@/components/ui";
import { getMaintenanceSettings } from "@/lib/data";
import { demolageAktivt } from "@/lib/demo";

export const metadata: Metadata = {
  title: "Vanliga frågor",
  description: "Svar på det som boende oftast undrar över, från tvättstuga till föreningsstämma.",
};

function AkutNummer({ label, phone }: { label: string; phone: string }) {
  if (!phone) return null;
  return (
    <div className="mt-4">
      <p className="text-sm font-semibold text-ink">{label}</p>
      <PhoneLink
        phone={phone}
        className="font-display text-2xl tracking-tight text-ink transition-colors hover:text-moss"
      />
    </div>
  );
}

export default async function FaqPage() {
  const demo = demolageAktivt();
  const settings = await getMaintenanceSettings();
  // Exempelnumren bara på demosajten: en riktig förening ska aldrig visa ett
  // påhittat journummer.
  const caretakerPhone =
    settings.caretakerPhone || (demo ? faqEmergencyExamples.caretakerPhone : "");
  const emergencyPhone =
    settings.emergencyPhone || (demo ? faqEmergencyExamples.emergencyPhone : "");

  const noteClass = "mt-6 text-sm text-muted";

  return (
    <Section>
      <Container className="max-w-7xl">
        <PageIntro
          eyebrow="För boende"
          title="Vanliga frågor"
          description="Välj ett ämne, så visas svaren på det som boende oftast undrar över."
        />

        <div className="mt-12">
          <FaqTopics
            topics={faqTopics}
            note={
              demo ? (
                // Som i sidfoten: demon har inga konton, och /admin/demo är en route.
                <p key="note" className={noteClass}>
                  Det finns fler sidor för boende och medlemmar.{" "}
                  <a href="/admin/demo" className="link-inline">
                    Logga in
                  </a>
                  .
                </p>
              ) : (
                <GuestOnly key="note">
                  <p className={noteClass}>
                    Det finns fler sidor för boende och medlemmar.{" "}
                    <Link href="/logga-in" className="link-inline">
                      Logga in
                    </Link>{" "}
                    eller{" "}
                    <Link href="/registrera" className="link-inline">
                      ansök om konto
                    </Link>
                    .
                  </p>
                </GuestOnly>
              )
            }
            aside={
              caretakerPhone || emergencyPhone ? (
                <div key="akut" className="rounded-[1.75rem] border border-border bg-surface px-7 py-7 sm:px-8">
                  <h2 className="eyebrow">Akut fel</h2>
                  <AkutNummer label="Vardagar 7–16 – förvaltaren" phone={caretakerPhone} />
                  <AkutNummer label="Kvällar, nätter och helger – jouren" phone={emergencyPhone} />
                  <p className="mt-4 text-sm leading-relaxed text-muted">
                    {settings.emergencyText ||
                      "Vattenläcka, strömavbrott eller annat som inte kan vänta."}
                  </p>
                </div>
              ) : null
            }
          />
        </div>
      </Container>
    </Section>
  );
}
