import { Fragment, useEffect, useState } from "react";

/** Every database type the app backs up and restores, in the order they are typed. */
export const ENGINE_NAMES = ["PostgreSQL", "MySQL", "MariaDB", "SQL Server", "Oracle", "CockroachDB", "MongoDB", "Redis", "SQLite"];

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Headline word that types out each database name in turn (type → hold → erase → next).
 * By default it sits on its own line, so the headline does not reflow while a name is typed.
 * `inline` renders it as a fixed-width chip inside a sentence, so the rest of the text never moves.
 */
export default function TypedEngine({ words = ENGINE_NAMES, className = "", inline = false }) {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(words[0]);
  const [phase, setPhase] = useState("hold"); // type | hold | erase

  useEffect(() => {
    const word = words[index % words.length];
    if (prefersReducedMotion()) {
      const timer = setTimeout(() => {
        const next = (index + 1) % words.length;
        setIndex(next);
        setText(words[next]);
      }, 2400);
      return () => clearTimeout(timer);
    }
    let timer;
    if (phase === "hold") timer = setTimeout(() => setPhase("erase"), 1900);
    else if (phase === "erase") {
      if (text.length === 0) {
        setIndex((index + 1) % words.length);
        setPhase("type");
      } else timer = setTimeout(() => setText(text.slice(0, -1)), 38);
    } else if (text.length < word.length) timer = setTimeout(() => setText(word.slice(0, text.length + 1)), 75);
    else setPhase("hold");
    return () => clearTimeout(timer);
  }, [index, phase, text, words]);

  if (inline) {
    return (
      <span
        className={`mx-0.5 inline-block w-[12.5ch] whitespace-nowrap rounded-full border border-line bg-raised/60 px-2 text-start align-baseline font-medium leading-[1.5] ${className}`}
        dir="ltr"
      >
        <span className="type-caret gradient-text">{text}</span>
      </span>
    );
  }

  return (
    <span className={`block min-h-[1.12em] whitespace-nowrap ${className}`} dir="ltr">
      <span className="type-caret gradient-text">{text}</span>
    </span>
  );
}

/**
 * Splits a translated sentence on its {slot} placeholders and puts the given node in each,
 * e.g. renderSlots(t("… the {engine} on your computer …"), { engine: <TypedEngine inline /> }).
 */
export function renderSlots(text, slots) {
  return text.split(/(\{\w+\})/).map((part, index) => {
    const key = part.match(/^\{(\w+)\}$/)?.[1];
    return key && key in slots ? <Fragment key={index}>{slots[key]}</Fragment> : <Fragment key={index}>{part}</Fragment>;
  });
}
