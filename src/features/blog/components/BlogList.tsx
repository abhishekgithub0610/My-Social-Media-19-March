"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment } from "react";
import { BlogDate, BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import { useBlogs } from "../hooks/useBlogs";
import { blogCoverUrl } from "../services/blogApi";
import BlogCover from "./BlogCover";
import BlogSearchForm from "./BlogSearchForm";
import BlogSidebar from "./BlogSidebar";
import styles from "./blogs.module.css";

const pageSize = 12;
const categoryColors = new Map([
  ["lifestyle", "danger"], ["sports", "info"], ["business", "success"], ["technology", "warning"],
]);

export default function BlogList() {
  const params = useSearchParams();
  const router = useRouter();
  const category = params.get("category")?.trim().slice(0, 40) || undefined;
  const tag = params.get("tag")?.trim().slice(0, 40) || undefined;
  const search = params.get("q")?.trim().slice(0, 160) || "";
  const rawPage = Number(params.get("page")) || 1;
  const page = Number.isInteger(rawPage) ? Math.min(1000000, Math.max(1, rawPage)) : 1;
  const blogs = useBlogs((page - 1) * pageSize, pageSize, { category, tag, search: search || undefined });
  const recent = useBlogs(0, 4);
  const currentQuery = params.toString();
  const listUrl = currentQuery ? `/blogs?${currentQuery}` : "/blogs";

  function setFilter(name: "category" | "tag" | "q" | "page", value?: string) {
    const next = new URLSearchParams(params.toString());
    if (name !== "page") next.delete("page");
    if (value) next.set(name, value);
    else next.delete(name);
    const query = next.toString();
    router.push(query ? `/blogs?${query}` : "/blogs", { scroll: false });
  }

  const hasFilters = Boolean(category || tag || search);

  return (
    <div className="row g-4 align-items-start">
      <div className="col-lg-8">
        <section id="latest-blogs" className={`bg-mode p-4 ${styles.list}`} aria-labelledby="latest-blogs-title">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
            <h1 id="latest-blogs-title" className="h4 mb-0">Latest blogs</h1>
            <div className="d-flex flex-wrap gap-2">
              <Link href="/blogs/saved" className="btn btn-outline-primary btn-sm">Saved blogs</Link>
              {recent.data?.canPublish && (
                <>
                  <Link href="/blogs/manage" className="btn btn-outline-primary btn-sm">Manage blogs</Link>
                  <Link href="/blogs/new" className="btn btn-primary btn-sm">Write a blog</Link>
                </>
              )}
            </div>
          </div>
          <BlogSearchForm key={search} value={search} onSearch={(value) => setFilter("q", value)} />
          {hasFilters && (
            <div className="d-flex flex-wrap gap-2 align-items-center mb-3 small" aria-live="polite">
              {search && <span>Search “{search}”</span>}
              {category && <span className="badge bg-primary bg-opacity-10 text-primary">{category}</span>}
              {tag && <span className="badge bg-secondary bg-opacity-10 text-secondary">#{tag}</span>}
              <Link href="/blogs" scroll={false} className="btn btn-link btn-sm p-0">Clear filters</Link>
            </div>
          )}
          {blogs.isPending && <p role="status" className="mb-0">Loading blogs...</p>}
          {blogs.isError && <BlogLoadError retry={() => void blogs.refetch()} />}
          {blogs.data?.items.length === 0 && (
            <p className="mb-0">{hasFilters ? "No blogs match your filters." : "No blogs found."}</p>
          )}
          {blogs.data?.items.map((blog, index) => {
            const labels = blog.categories ?? (blog.category ? [blog.category] : []);
            return (
              <Fragment key={blog.id}>
                {index > 0 && <hr className="my-4" />}
                <article className="position-relative row g-3 text-break">
                  <div className="col-4">
                    <BlogCover src={blog.coverImageName ? blogCoverUrl(blog.coverImageName, blog.id) : undefined} />
                  </div>
                  <div className="col-8">
                    <div className="d-flex flex-wrap gap-1">
                      {labels.map((label) => {
                        const color = categoryColors.get(label.toLowerCase()) ?? "primary";
                        return <span key={label} className={`badge bg-${color} bg-opacity-10 text-${color} mb-2`}>{label}</span>;
                      })}
                    </div>
                    <h2 className="h5 mb-2">
                      <Link href={{ pathname: blogPath(blog), query: { from: listUrl } }}
                        className="btn-link stretched-link text-reset fw-bold">{blog.title}</Link>
                    </h2>
                    <p className="d-none d-sm-block mb-2">{blog.summary}</p>
                    <small className="text-secondary"><BlogDate value={blog.publishedAt} /></small>
                  </div>
                </article>
              </Fragment>
            );
          })}
          {(page > 1 || blogs.data?.hasMore) && (
            <nav aria-label="Blog pages" className="d-flex align-items-center justify-content-center gap-3 mt-4">
              <button type="button" className="btn btn-outline-primary" disabled={page === 1}
                onClick={() => setFilter("page", page === 2 ? undefined : String(page - 1))}>Previous</button>
              <span aria-live="polite">Page {page}</span>
              <button type="button" className="btn btn-outline-primary" disabled={!blogs.data?.hasMore}
                onClick={() => setFilter("page", String(page + 1))}>Next</button>
            </nav>
          )}
        </section>
      </div>
      <BlogSidebar recent={recent} category={category} tag={tag} listUrl={listUrl}
        onSelectCategory={(value) => setFilter("category", value)}
        onSelectTag={(value) => setFilter("tag", value)} />
    </div>
  );
}
