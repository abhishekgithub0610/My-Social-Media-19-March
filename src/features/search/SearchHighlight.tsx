import styles from "./search.module.css";

export function SearchHighlight({ text, query, matchWords = false }: { text: string; query: string; matchWords?: boolean }) {
  const term = query.trim();
  if (!term) return text;

  const terms = matchWords ? [term, ...term.split(/\s+/).sort((a, b) => b.length - a.length)] : [term];
  const literal = [...new Set(terms)].map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const parts = text.split(new RegExp(`(${literal})`, "giu"));

  return parts.map((part, index) => index % 2
    ? <mark key={index} className={styles.highlight}>{part}</mark>
    : part);
}
