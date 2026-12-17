import { useRef, useState } from "react";
import { FAQ_GROUPS } from "../../pages/plans/faqData.js";

const POLICY = [
  ["Legal & trust", "/legal/index.html"],
  ["Terms", "/legal/terms.html"],
  ["Privacy", "/legal/privacy.html"],
  ["Subscriptions & refunds", "/legal/billing.html"],
  ["Cookies & storage", "/legal/cookies.html"],
];

/** Answer parts are text or {href,label} links; rendered as React nodes, never HTML. */
function Parts({ parts }) {
  return parts.map((part, i) => (typeof part === "string" ? <span key={i}>{part}</span> : <a key={i} href={part.href}>{part.label}</a>));
}
const plainText = (parts) => parts.map((part) => (typeof part === "string" ? part : part.label)).join(" ");

/** Legacy planFaq() markup: searchable topic FAQ with the policy footer. */
export default function FaqSection() {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("all");
  const rootRef = useRef(null);
  const groupRefs = useRef([]);
  const needle = query.trim().toLowerCase();
  const groups = FAQ_GROUPS.map((group) => ({
    ...group,
    questions: group.questions.filter(([q, parts]) => !needle || `${q} ${plainText(parts)}`.toLowerCase().includes(needle)),
  }));
  const matches = groups.reduce((sum, group) => sum + group.questions.length, 0);

  function jump(key, node) {
    setTopic(key);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <>
      <section className="plan-faq-section" aria-labelledby="plan-faq-title" ref={rootRef}>
        <header>
          <p className="pricing-eyebrow">A few things you might be wondering</p>
          <h2 id="plan-faq-title">Questions? We’ve got you.</h2>
          <p>Plans, people and payments, without the fine-print hunt.</p>
        </header>
        <label className="faq-search">
          <span className="sr-only">Search FAQs</span>
          <input type="search" placeholder="Search questions and answers" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <nav className="faq-topic-nav" aria-label="FAQ topics">
          <button type="button" aria-pressed={topic === "all"} onClick={() => jump("all", rootRef.current)}>All topics</button>
          {FAQ_GROUPS.map((group, index) => (
            <button key={group.title} type="button" aria-pressed={topic === `faq-topic-${index}`} onClick={() => jump(`faq-topic-${index}`, groupRefs.current[index])}>{group.title}</button>
          ))}
        </nav>
        <p className="faq-result-status sr-only" role="status" aria-live="polite">{matches === 0 ? "No matching answers" : `${matches} matching answers`}</p>
        <p className="faq-no-results" hidden={matches > 0}>No matching answers. Try a different word or contact <a href="mailto:info@noxstdio.com">our team</a>.</p>
        <div className="plan-faq-groups">
          {groups.map((group, index) => (
            <section key={group.title} className="plan-faq-group" id={`faq-topic-${index}`} ref={(node) => { groupRefs.current[index] = node; }} hidden={group.questions.length === 0}>
              <h3 tabIndex={-1}>{group.title}</h3>
              {group.questions.map(([question, parts]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <div className="plan-faq-answer"><p><Parts parts={parts} /></p></div>
                </details>
              ))}
            </section>
          ))}
        </div>
      </section>
      <footer className="plan-policy-footer">
        <p><strong>NOX Archive</strong> · A software branch of <a href="https://www.noxstdio.com/">The NOX Projects</a></p>
        <nav aria-label="Legal policies">
          {POLICY.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </footer>
    </>
  );
}
