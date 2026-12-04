import { useEffect, useRef, useState } from "react";

export type AnalysisSection = { id: string; label: string };

/** Sticky chip row (phones only, via CSS) that jumps between Analysis cards. */
export default function AnalysisSectionNav({ sections }: { sections: AnalysisSection[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const first = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (first) setActive(first.target.id);
    }, { rootMargin: "-140px 0px -60% 0px" });
    for (const section of sections) {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [sections]);

  useEffect(() => {
    navRef.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  function jump(id: string) {
    setActive(id);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  return (
    <nav aria-label="Analysis sections" className="analysis-subnav" ref={navRef}>
      {sections.map((section) => (
        <button
          aria-current={active === section.id ? "true" : undefined}
          key={section.id}
          onClick={() => jump(section.id)}
          type="button"
        >{section.label}</button>
      ))}
    </nav>
  );
}
