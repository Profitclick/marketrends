import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Navigation } from "@/components/Navigation";
import { NewsFooter } from "@/components/NewsFooter";
import type { ToolFaq } from "@/lib/tools/registry";

const label = "text-[11px] font-bold uppercase tracking-widest text-destructive";
const labelFont = { fontFamily: "'Inter', sans-serif" };
const sectionHeading = `${label} mb-6 border-b-2 border-foreground pb-2`;
const prose = "max-w-[70ch] space-y-4 text-[17px] md:text-[19px] leading-[1.7]";

interface Props {
  name: string;
  intro: string;
  children: ReactNode; // selve kalkulatoren
  methodology: ReactNode;
  faq: ToolFaq[];
  related: ReactNode; // <li>-elementer med lenker til offentlig innhold
  disclaimer: string;
}

export function ToolPageTemplate({ name, intro, children, methodology, faq, related, disclaimer }: Props) {
  return (
    <div className="min-h-dvh bg-background">
      <Navigation />
      <main className="max-w-[1200px] mx-auto px-4 py-10">
        <nav aria-label="Brødsmulesti" className="mb-6 text-sm text-muted-foreground" style={labelFont}>
          <ol className="flex flex-wrap items-center gap-2">
            <li><Link to="/" className="underline-offset-4 hover:underline">Hjem</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link to="/tools" className="underline-offset-4 hover:underline">Verktøy</Link></li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-foreground">{name}</li>
          </ol>
        </nav>

        <header className="mb-10 max-w-2xl">
          <span className={`${label} mb-3 block`} style={labelFont}>Verktøy</span>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">{name}</h1>
          <p className="text-lg text-muted-foreground">{intro}</p>
        </header>

        <section aria-label="Kalkulator" className="mb-16">{children}</section>

        <section className="mb-16" aria-labelledby="tool-method">
          <h2 id="tool-method" className={sectionHeading} style={labelFont}>Slik regner vi</h2>
          <div className={prose}>{methodology}</div>
        </section>

        <section className="mb-16" aria-labelledby="tool-faq">
          <h2 id="tool-faq" className={sectionHeading} style={labelFont}>Spørsmål og svar</h2>
          <div className="max-w-[70ch] space-y-8">
            {faq.map(({ q, a }) => (
              <div key={q}>
                <h3 className="text-xl font-bold leading-tight mb-2">{q}</h3>
                <p className="text-[17px] md:text-[19px] leading-[1.7]">{a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-16" aria-labelledby="tool-related">
          <h2 id="tool-related" className={sectionHeading} style={labelFont}>Les videre</h2>
          <ul className="max-w-[70ch] space-y-2 text-[17px] md:text-[19px] leading-[1.7] [&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:text-destructive">
            {related}
          </ul>
        </section>

        <p className="max-w-[70ch] border-t border-border pt-4 text-sm text-muted-foreground">{disclaimer}</p>
      </main>
      <NewsFooter />
    </div>
  );
}
