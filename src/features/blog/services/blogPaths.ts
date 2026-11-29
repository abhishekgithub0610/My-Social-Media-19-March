type ArticleLink = {id: string; title: string};

export function blogPath({ id, title }: ArticleLink) {
  const normalized = title.normalize("NFC").toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").replace(/^-+|-+$/g, "");
  const slug = Array.from(normalized).slice(0, 72).join("").replace(/-+$/g, "");
  return `/blogs/${encodeURIComponent(slug || "article")}--${id}`;
}

export function blogIdFromPath(value: string) {
  const match = /--([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(value);
  return match?.[1] ?? value;
}
