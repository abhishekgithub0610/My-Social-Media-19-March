"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { useState } from "react";
import { BlogDate, BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import { useBlogs } from "../hooks/useBlogs";
import type { BlogSummary } from "../services/blogApi";
import BlogDeleteDialog from "./BlogDeleteDialog";
import BlogSearchForm from "./BlogSearchForm";

const pageSize = 12;
const managePath = "/blogs/manage";

export default function BlogManagement() {
  const access = useBlogs(0, 1);
  const canManage = Boolean(access.data?.canPublish);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | "draft" | "scheduled" | "published">("");
  const [page, setPage] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<BlogSummary>();
  const blogs = useBlogs(page * pageSize, pageSize, { manage: true, search: search || undefined, status: status || undefined }, canManage);

  return (
    <>
      <Link href="/blogs" className="d-inline-block mb-3">Back to blogs</Link>
      <section className="card card-body p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <h1 className="h4 mb-0">Manage blogs</h1>
          {canManage && <Link href="/blogs/new" className="btn btn-primary">Write a blog</Link>}
        </div>
        {access.isPending && <p role="status">Checking admin access...</p>}
        {access.isError && <BlogLoadError retry={() => void access.refetch()} />}
        {access.data?.canPublish === false && <p className="mb-0">Only admins can manage blogs.</p>}
        {canManage && (
          <>
            <BlogSearchForm value={search} onSearch={(value) => { setSearch(value); setPage(0); }} />
            <div className="mb-3">
              <label htmlFor="blog-status" className="form-label">Status</label>
              <select id="blog-status" className="form-select w-auto" value={status}
                onChange={(event) => { setStatus(event.target.value as typeof status); setPage(0); }}>
                <option value="">All statuses</option>
                <option value="draft">Drafts</option>
                <option value="scheduled">Scheduled</option>
                <option value="published">Published</option>
              </select>
            </div>
            {blogs.isPending && <p role="status">Loading blogs...</p>}
            {blogs.isError && <BlogLoadError retry={() => void blogs.refetch()} />}
            {blogs.data?.items.length === 0 && <p className="mb-0">No blogs match your search.</p>}
            <ul className="list-unstyled mb-0">
              {blogs.data?.items.map((blog) => (
                <li key={blog.id} className="d-flex flex-wrap align-items-center justify-content-between gap-2 py-3 border-bottom">
                  <div className="text-break">
                    <Link className="fw-semibold" href={{ pathname: blogPath(blog), query: { from: managePath } }}>{blog.title}</Link>
                    <div className="d-flex flex-wrap align-items-center gap-2 small text-secondary">
                      <span className={`badge bg-${blog.isDraft ? "warning" : "success"} bg-opacity-10 text-${blog.isDraft ? "warning" : "success"}`}>
                        {blog.isScheduled ? "Scheduled" : blog.isDraft ? "Draft" : "Published"}
                      </span>
                      <span>{blog.categories?.join(", ") ?? blog.category}</span>
                      {blog.isScheduled
                        ? <time dateTime={blog.publishedAt}>{new Date(blog.publishedAt).toLocaleString()}</time>
                        : <BlogDate value={blog.updatedAt ?? blog.publishedAt} />}
                    </div>
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    <Link className="btn btn-sm btn-outline-primary" aria-label={`Edit ${blog.title}`}
                      href={{ pathname: blogPath(blog), query: { from: managePath, edit: "1" } }}>Edit</Link>
                    <button className="btn btn-sm btn-outline-danger" aria-label={`Delete ${blog.title}`}
                      type="button" onClick={() => setDeleteTarget(blog)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
            {(page > 0 || blogs.data?.hasMore) && (
              <nav aria-label="Management pages" className="d-flex justify-content-center align-items-center gap-3 mt-4">
                <button type="button" className="btn btn-outline-primary" disabled={page === 0}
                  onClick={() => setPage(page - 1)}>Previous</button>
                <span>Page {page + 1}</span>
                <button type="button" className="btn btn-outline-primary" disabled={!blogs.data?.hasMore}
                  onClick={() => setPage(page + 1)}>Next</button>
              </nav>
            )}
          </>
        )}
      </section>
      {deleteTarget && canManage && (
        <BlogDeleteDialog id={deleteTarget.id} title={deleteTarget.title} onClose={() => setDeleteTarget(undefined)}
          onDeleted={() => {
            if (page > 0 && blogs.data?.items.length === 1) setPage(page - 1);
            setDeleteTarget(undefined);
          }} />
      )}
    </>
  );
}
