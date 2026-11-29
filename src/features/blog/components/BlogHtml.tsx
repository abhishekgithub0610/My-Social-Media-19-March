"use client";

import { createElement, type CSSProperties, type ReactNode } from "react";

const allowedTags = new Set([
  "a", "abbr", "b", "blockquote", "br", "caption", "code", "dd", "del", "div",
  "dl", "dt", "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5",
  "h6", "hr", "i", "img", "li", "mark", "ol", "p", "pre", "s", "small",
  "span", "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th",
  "thead", "tr", "u", "ul",
]);
const voidTags = new Set(["br", "hr", "img"]);
const discardedTags = new Set([
  "audio", "button", "embed", "form", "iframe", "noscript", "object",
  "script", "style", "template", "textarea", "video",
]);

const discardSelector = [...discardedTags].join(",");

function safeUrl(raw: string | null, allowedProtocols: string[]) {
  if (!raw?.trim()) return undefined;

  try {
    const url = new URL(raw, window.location.href);
    return allowedProtocols.includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}


type ArticleHeading = { id: string; title: string; level: number };

function headingLabel(node: Node, depth = 0): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement) || depth > 80 || discardedTags.has(node.localName)) return "";
  return Array.from(node.childNodes, (child) => headingLabel(child, depth + 1)).join("");
}

function renderNode(node: Node, key: string, depth: number, headings?: ArticleHeading[]): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (!(node instanceof HTMLElement) || depth > 80) return null;

  const tag = node.localName;
  if (discardedTags.has(tag)) return null;

  const props: Record<string, string | number | CSSProperties> = { key };
  if (headings && /^h[1-6]$/.test(tag)) {
    const title = headingLabel(node).trim().replace(/\s+/g, " ");
    if (title) {
      const id = `article-section-${headings.length + 1}`;
      headings.push({ id, title, level: Number(tag[1]) });
      props.id = id;
      props.tabIndex = -1;
      props.style = { scrollMarginTop: "5rem" };
    }
  }
  if (tag === "a") {
    const href = safeUrl(node.getAttribute("href"), ["http:", "https:", "mailto:", "tel:"]);
    if (href) props.href = href;
  }
  if (tag === "img") {
    const src = safeUrl(node.getAttribute("src"), ["http:", "https:"]);
    if (!src) return null;
    return createElement("img", {
      key,
      src,
      alt: node.getAttribute("alt") ?? "",
      className: "img-fluid",
      loading: "lazy",
      referrerPolicy: "no-referrer",
    });
  }

  const children = Array.from(node.childNodes, (child, index) =>
    renderNode(child, `${key}.${index}`, depth + 1, headings),
  );

  if (!allowedTags.has(tag)) return children;
  if (voidTags.has(tag)) return createElement(tag, props);
  return createElement(tag, props, children);
}

export default function BlogHtml({ source, showContents = false }: { source: string; showContents?: boolean }) {
  if (typeof document === "undefined") return null;

  // A detached template keeps pasted HTML inert. Only rebuilt elements reach the page.
  const template = document.createElement("template");
  template.innerHTML = source;
  const headings: ArticleHeading[] = [];
  const children = Array.from(template.content.childNodes, (node, index) =>
    renderNode(node, String(index), 0, showContents ? headings : undefined),
  );
  const firstLevel = Math.min(...headings.map(({ level }) => level));

  return (
    <>
      {headings.length >= 3 && (
        <nav aria-label="Table of contents" className="border rounded p-3 mb-4">
          <h2 className="h6">On this page</h2>
          <ul className="list-unstyled mb-0">
            {headings.map(({ id, title, level }) => (
              <li key={id} style={{ marginInlineStart: `${Math.min(level - firstLevel, 3)}rem` }}>
                <a className="d-inline-block py-1" href={`#${id}`}>{title}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="overflow-auto">{children}</div>
    </>
  );
}

export function inspectBlogHtml(source: string) {
  let missingAlt = 0;
  let headingIssues = 0;
  let previousLevel = 1;
  if (typeof document === "undefined") return { missingAlt, headingIssues };

  const template = document.createElement("template");
  template.innerHTML = source;
  for (const element of template.content.querySelectorAll("img,h1,h2,h3,h4,h5,h6")) {
    if (!(element instanceof HTMLElement) || element.closest(discardSelector)) continue;
    if (element.localName === "img") {
      if (!element.hasAttribute("alt") && safeUrl(element.getAttribute("src"), ["http:", "https:"])) missingAlt++;
      continue;
    }
    const level = Number(element.localName[1]);
    if (level === 1 || level > previousLevel + 1) headingIssues++;
    previousLevel = level;
  }

  return { missingAlt, headingIssues };
}
