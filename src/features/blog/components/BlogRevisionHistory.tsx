"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useAuthStore } from "@/features/account/store/authStore";
import { BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import { listBlogRevisions, type Blog, type BlogRevision } from "../services/blogApi";
import BlogContent from "./BlogContent";

function changedFields(blog: Blog, revision: BlogRevision) {
  const old = revision.content;
  const categories = blog.categories ?? (blog.category ? [blog.category] : []);
  const sameList = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

  return [
    blog.title !== old.title && "Title",
    blog.summary !== old.summary && "Summary",
    blog.body !== old.body && "Article",
    blog.isHtml !== old.isHtml && "Format",
    !sameList(categories, old.categories) && "Categories",
    !sameList(blog.tags ?? [], old.tags) && "Tags",
  ].filter(Boolean);
}

export default function BlogRevisionHistory({ blog, onClose, onRestore }: {
  blog: Blog;
  onClose: () => void;
  onRestore: (revision: BlogRevision) => void;
}) {
  const account = useAuthStore((state) => state.user?.id);
  const [page, setPage] = useState(0);
  const revisions = useQuery({
    queryKey: ["blogs", "revisions", account, blog.id, page, blog.updatedAt],
    queryFn: ({ signal }) => listBlogRevisions(blog.id, page * 10, signal),
  });

  return (
    <Modal size="lg" show onHide={onClose} aria-labelledby="blog-revisions-title">
      <Modal.Header closeButton><Modal.Title id="blog-revisions-title">Revision history</Modal.Title></Modal.Header>
      <Modal.Body>
        {revisions.isPending && <p role="status">Loading revisions...</p>}
        {revisions.isError && <BlogLoadError retry={() => void revisions.refetch()} />}
        {revisions.data?.items.length === 0 && <p>No revisions recorded yet.</p>}
        <p className="small text-secondary">Load an earlier version into the editor and review it before saving. This restores article content and labels.</p>
        {revisions.data?.items.map((revision) => {
          const fields = changedFields(blog, revision);
          return (
            <details className="border rounded p-3 mb-2" key={revision.id}>
              <summary>
                {new Date(revision.changedAt).toLocaleString()} · {revision.editedBy || "Admin"}
              </summary>
              <p className="small text-secondary mt-2">Different from current: {fields.join(", ") || "No text or label changes"}</p>
              <BlogContent {...revision.content} preview />
              <button type="button" className="btn btn-sm btn-outline-primary mt-3" onClick={() => onRestore(revision)}>
                Load into editor
              </button>
            </details>
          );
        })}
        {(page > 0 || revisions.data?.hasMore) && (
          <nav className="d-flex gap-2 mt-3" aria-label="Revision pages">
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</button>
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={!revisions.data?.hasMore} onClick={() => setPage(page + 1)}>Older</button>
          </nav>
        )}
      </Modal.Body>
    </Modal>
  );
}
