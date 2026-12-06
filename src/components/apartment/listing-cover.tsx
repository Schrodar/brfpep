"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useHeronKlar } from "@/lib/hero-laddning";

/**
 * Annonskortets omslagsbild på startsidan. Den läggs in först när herons bilder
 * har laddat klart – eller tidigare, om kortet hunnit komma nära skärmen –
 * så att startsidan laddar heron först.
 */
export function ListingCover({ src, alt }: { src: string; alt: string }) {
  const heronKlar = useHeronKlar();
  const ref = useRef<HTMLDivElement>(null);
  const [nara, setNara] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || heronKlar) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNara(true);
          obs.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [heronKlar]);

  return (
    <div ref={ref} className="absolute inset-0">
      {heronKlar || nara ? (
        <Image
          src={src}
          alt={alt}
          fill
          loading="eager"
          className="card-lift-image object-cover"
          sizes="(max-width: 768px) 100vw, 33vw"
        />
      ) : null}
    </div>
  );
}
