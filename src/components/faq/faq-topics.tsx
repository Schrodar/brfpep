"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FaqTopic } from "@/config/faq";
import { cn } from "@/lib/utils";

const PANEL_ID = "faq-svar";

/** Raderna i den gröna rutan: ett ämne på sidan eller en länk till en annan sida. */
const VANLIGAST: ({ label: string } & ({ topic: string } | { href: string }))[] = [
  { label: "Boka tvättstuga", topic: "tvattstuga" },
  { label: "Felanmälan", href: "/felanmalan" },
  { label: "Parkering & laddplats", topic: "parkering" },
];

const vanligastRad =
  "group flex w-full items-center justify-between gap-4 py-4 text-left font-medium text-white transition-colors duration-200 hover:text-amber-200 focus-visible:outline-amber-300";

function Pil() {
  return (
    <span
      aria-hidden="true"
      className="text-amber-400 transition-transform duration-300 ease-out group-hover:translate-x-1 motion-reduce:transform-none"
    >
      →
    </span>
  );
}

/**
 * Ämnena som ett rutnät med sidokolumn. Ett klick på en ruta visar frågorna
 * och svaren under rutnätet; ett klick till stänger dem. Alla svar finns i
 * sidans HTML (hidden), så att en sökmotor också hittar dem.
 */
export function FaqTopics({
  topics,
  note,
  aside,
}: {
  topics: FaqTopic[];
  /** Raden under rutnätet. */
  note?: ReactNode;
  /** Rutan under "Vanligast just nu". */
  aside?: ReactNode;
}) {
  // `klick` ökar även när samma ämne väljs igen från sidokolumnen, så att
  // sidan rullar till svaren varje gång.
  const [vald, setVald] = useState<{ id: string | null; klick: number }>({ id: null, klick: 0 });
  const panelRef = useRef<HTMLDivElement>(null);

  const visa = (id: string | null) => setVald((v) => ({ id, klick: v.klick + 1 }));

  function stang() {
    const id = vald.id;
    visa(null);
    if (id) document.getElementById(`faq-ruta-${id}`)?.focus();
  }

  useEffect(() => {
    const panel = panelRef.current;
    if (!vald.id || !panel) return;
    panel.querySelector<HTMLElement>(`#faq-rubrik-${vald.id}`)?.focus({ preventScroll: true });
    const lugnt = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ block: "nearest", behavior: lugnt ? "auto" : "smooth" });
  }, [vald]);

  return (
    <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
      <div className="min-w-0">
        {/* gap-px över kantfärgen ger linjerna mellan rutorna, oavsett antal kolumner. */}
        <ul
          data-tour="vanliga-fragor"
          className="grid gap-px overflow-hidden rounded-[1.75rem] border border-border bg-border sm:grid-cols-2 md:grid-cols-3"
        >
          {topics.map((topic) => {
            const open = topic.id === vald.id;
            return (
              <li key={topic.id} className="flex sm:last:odd:col-span-2 md:last:odd:col-span-1">
                <button
                  id={`faq-ruta-${topic.id}`}
                  type="button"
                  aria-expanded={open}
                  aria-controls={PANEL_ID}
                  onClick={() => visa(open ? null : topic.id)}
                  className={cn(
                    "flex w-full flex-col items-start px-6 py-6 text-left transition-colors duration-200 focus-visible:-outline-offset-4 sm:py-7",
                    open ? "bg-sand/60" : "bg-surface hover:bg-bone",
                  )}
                >
                  <span className="font-display text-[1.375rem] leading-snug tracking-tight text-ink">
                    {topic.title}
                  </span>
                  <span className="mt-2 text-sm leading-relaxed text-muted">{topic.summary}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div
          id={PANEL_ID}
          ref={panelRef}
          // Marginalen håller svaren fria från demorutan längst ned på mobilen.
          className="scroll-mb-28 scroll-mt-6"
        >
          {topics.map((topic) => (
            <section
              key={topic.id}
              hidden={topic.id !== vald.id}
              aria-labelledby={`faq-rubrik-${topic.id}`}
              className="pt-6"
            >
              <div className="rounded-[1.75rem] border border-border bg-surface px-6 py-7 sm:px-8 sm:py-8">
                <div className="flex items-start justify-between gap-4">
                  <h2
                    id={`faq-rubrik-${topic.id}`}
                    tabIndex={-1}
                    className="title-section focus:outline-none"
                  >
                    {topic.title}
                  </h2>
                  <button
                    type="button"
                    onClick={stang}
                    className="-mr-2 min-h-11 shrink-0 px-2 text-sm font-medium text-moss transition-colors hover:text-ink"
                  >
                    Stäng
                  </button>
                </div>
                <div className="mt-4 divide-y divide-border">
                  {topic.questions.map((q) => (
                    <div key={q.question} className="py-5 last:pb-0">
                      <h3 className="font-semibold text-ink">{q.question}</h3>
                      <p className="mt-1.5 max-w-2xl leading-relaxed text-muted">{q.answer}</p>
                      {q.link ? (
                        <Link href={q.link.href} className="link-more mt-3">
                          {q.link.label}{" "}
                          <span aria-hidden="true" className="arrow">→</span>
                        </Link>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>

        {note}
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
        <div className="rounded-[1.75rem] bg-brand-900 px-7 pb-5 pt-7 sm:px-8 sm:pt-8">
          <h2 className="font-display text-2xl tracking-tight text-white">Vanligast just nu</h2>
          <ul className="mt-4 divide-y divide-white/20">
            {VANLIGAST.map((rad) => (
              <li key={rad.label}>
                {"href" in rad ? (
                  <Link href={rad.href} className={vanligastRad}>
                    {rad.label}
                    <Pil />
                  </Link>
                ) : (
                  <button type="button" onClick={() => visa(rad.topic)} className={vanligastRad}>
                    {rad.label}
                    <Pil />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
        {aside}
      </div>
    </div>
  );
}
