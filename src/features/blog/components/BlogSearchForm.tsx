"use client";

import type { FormEvent } from "react";

export default function BlogSearchForm({
  value,
  onSearch,
}: {
  value: string;
  onSearch: (value: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get("search") ?? "").trim());
  }

  return (
    <form role="search" aria-label="Search blogs" className="d-flex gap-2 mb-4" onSubmit={submit}>
      <label htmlFor="blog-search" className="visually-hidden">Search blogs</label>
      <input id="blog-search" name="search" type="search" className="form-control" defaultValue={value}
        placeholder="Search titles and summaries" maxLength={160} />
      <button type="submit" className="btn btn-outline-primary">Search</button>
    </form>
  );
}
