"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import { isMissingBlog, useBlog, useBlogCoverUrl, useBlogs } from "../hooks/useBlogs";
import BlogBookmark from "./BlogBookmark";
import RelatedBlogs from "./RelatedBlogs";
import BlogContent from "./BlogContent";
import BlogDeleteDialog from "./BlogDeleteDialog";
import BlogEditor from "./BlogEditor";
import BlogRevisionHistory from "./BlogRevisionHistory";
import type { BlogRevision } from "../services/blogApi";

export default function BlogArticle({
  id, returnTo, initialEdit,
}: {
  id: string;
  returnTo: string;
  initialEdit: boolean;
}) {
  const blog = useBlog(id);
  const coverUrl = useBlogCoverUrl(blog.data);
  const access = useBlogs(0, 1);
  const canManage = Boolean(access.data?.canPublish);
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(initialEdit);
  const [showDelete, setShowDelete] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [revision, setRevision] = useState<BlogRevision>();

  function closeEditor() {
    setIsEditing(false);
    setRevision(undefined);
    if (initialEdit && blog.data) {
      const query = new URLSearchParams({ from: returnTo });
      router.replace(blogPath(blog.data) + "?" + query.toString(), { scroll: false });
    }
  }

  return (
    <>
      <Link href={returnTo} className="d-inline-block mb-3">
        {returnTo === "/blogs/manage" ? "Back to manage blogs"
          : returnTo === "/blogs/saved" ? "Back to saved blogs" : "Back to blogs"}
      </Link>
      {blog.isPending && <p role="status">Loading blog...</p>}
      {blog.isError && (isMissingBlog(blog.error)
        ? <p role="status">This blog could not be found.</p>
        : <BlogLoadError retry={() => void blog.refetch()} />
      )}
      {blog.data && (canManage && isEditing ? (
        <section className="card card-body p-4">
          <h1 className="h4 mb-4">{blog.data.isScheduled ? "Edit scheduled blog" : blog.data.isDraft ? "Edit draft" : "Edit blog"}</h1>
          {revision && <p className="alert alert-info">Earlier content loaded. Review your changes before saving.</p>}
          <BlogEditor key={revision?.id ?? id} blog={revision ? { ...blog.data, ...revision.content } : blog.data}
            onSaved={closeEditor} onCancel={closeEditor} />
        </section>
      ) : (
        <article className="card card-body p-4 text-break">
          {canManage && (
            <div className="d-flex gap-2 mb-3">
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setIsEditing(true)}>
                {blog.data.isScheduled ? "Edit scheduled blog" : blog.data.isDraft ? "Edit draft" : "Edit blog"}
              </button>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowHistory(true)}>Revision history</button>
              <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setShowDelete(true)}>Delete blog</button>
            </div>
          )}
          <BlogContent {...blog.data} coverUrl={coverUrl} />
          {!blog.data.isDraft && !blog.data.isScheduled && <div className="mt-4"><BlogBookmark id={id} /></div>}
        </article>
      ))}
      {blog.data && !blog.data.isDraft && !blog.data.isScheduled && !(canManage && isEditing) && (
        <RelatedBlogs blog={blog.data} returnTo={returnTo} />
      )}
      {canManage && blog.data && showHistory && (
        <BlogRevisionHistory blog={blog.data} onClose={() => setShowHistory(false)}
          onRestore={(item) => {
            setRevision(item);
            setShowHistory(false);
            setIsEditing(true);
          }} />
      )}
      {canManage && blog.data && showDelete && (
        <BlogDeleteDialog id={id} title={blog.data.title} onClose={() => setShowDelete(false)}
          onDeleted={() => { setShowDelete(false); router.replace(returnTo); }} />
      )}
    </>
  );
}
