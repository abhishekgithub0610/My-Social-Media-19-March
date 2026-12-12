"use client";

import { useState } from "react";
import { BsFileEarmarkText, BsFlag, BsPerson } from "react-icons/bs";
import type { SearchHit } from "./searchApi";
import { SearchHighlight } from "./SearchHighlight";
import styles from "./search.module.css";

const kindLabel = { people: "Person", pages: "Page", blogs: "Blog", posts: "Post" };

function HitAvatar({ hit }: { hit: SearchHit }) {
  const [failed, setFailed] = useState(false);
  const root = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/?api\/?$/i, "").replace(/\/$/, "");
  const src = hit.image && (/^https?:\/\//i.test(hit.image) ? hit.image : `${root}/${hit.image.replace(/^\/+/, "")}`);
  const Icon = hit.kind === "people" ? BsPerson : hit.kind === "pages" ? BsFlag : BsFileEarmarkText;

  return (
    <span aria-hidden="true" className={styles.avatar}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onError={() => setFailed(true)} />
      ) : <Icon size={17} />}
    </span>
  );
}

export function SearchHitLabel({ hit, query }: { hit: SearchHit; query: string }) {
  const matchWords = hit.kind === "people" || hit.kind === "pages";
  const term = hit.kind === "people" ? query.replace(/^@/, "") : query;
  return (
    <span className={styles.hit}>
      <HitAvatar key={hit.image} hit={hit} />
      <span className={styles.hitText}>
        <span className={styles.title} title={hit.title}><SearchHighlight text={hit.title} query={term} matchWords={matchWords} /></span>
        <span className={styles.subtitle}>
          <SearchHighlight text={hit.matchedName ?? hit.subtitle ?? kindLabel[hit.kind]} query={term} matchWords={matchWords} />
        </span>
      </span>
    </span>
  );
}
