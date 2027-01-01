import type { ReactNode } from "react";
import { ArrowRight, Phone } from "lucide-react";
import { SITE } from "@/lib/seo/site";
import "@/styles/base/faq.css";

export type FaqItem = { q: string; a: ReactNode };

/** Two speech bubbles in the logo colours: a question and its answer. */
function FaqArt() {
  return (
    <svg className="faq-art" viewBox="0 0 220 150" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="faq-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7c04a" /><stop offset="1" stopColor="#e69910" /></linearGradient>
      </defs>
      <rect x="8" y="10" width="132" height="84" rx="22" fill="#18364a" />
      <path d="M36 92 L30 120 L62 94 Z" fill="#18364a" />
      <text x="74" y="70" textAnchor="middle" fontSize="50" fontWeight="800" fill="#f4ae1f" fontFamily="Inter, Arial, sans-serif">?</text>
      <rect x="92" y="62" width="120" height="70" rx="20" fill="url(#faq-gold)" />
      <path d="M186 130 L196 148 L168 131 Z" fill="#e69910" />
      <path d="M130 97 l12 12 l24 -24" fill="none" stroke="#0b2a43" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Questions and answers, the same on every page: the heading and a help card on the left (they
 * stay in view while reading), the questions on the right. Stacks on phones.
 */
export default function FaqSection({ id, title, intro, items, cta, className = "", children }: {
  id?: string; title: string; intro: string; items: FaqItem[];
  /** The help card's link, e.g. to sign up or see plans. */
  cta: { href: string; label: string };
  className?: string;
  /** Extra <details> rows after the items. */
  children?: ReactNode;
}) {
  return (
    <section className={"landing-wrap faq-split " + className} id={id}>
      <div className="faq-side">
        <span className="faq-kicker">FAQ</span>
        <h2>{title}</h2>
        <p>{intro}</p>
        <div className="faq-help">
          <FaqArt />
          <b>Still have a question?</b>
          <small>Set up your restaurant and try it yourself. It takes a few minutes.</small>
          <div className="faq-help-actions">
            <a className="faq-help-cta" href={cta.href}>{cta.label} <ArrowRight size={16} /></a>
            {SITE.phone && <a className="faq-help-call" href={"tel:" + SITE.phone}><Phone size={15} /> Call us</a>}
          </div>
        </div>
      </div>
      <div className="faq-list">
        {items.map((f) => <details key={f.q}><summary>{f.q}</summary><div className="faq-answer">{typeof f.a === "string" ? <p>{f.a}</p> : f.a}</div></details>)}
        {children}
      </div>
    </section>
  );
}
