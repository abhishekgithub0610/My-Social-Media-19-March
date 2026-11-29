"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { BlogDate, BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import { isMissingBlog, useBlog } from "../hooks/useBlogs";
import { useSavedBlogIds } from "../hooks/useBlogBookmarks";
import BlogBookmark from "./BlogBookmark";

function SavedBlog({ id }: { id: string }) {
  const blog = useBlog(id);
  return (
    <li className="border-top py-3 d-flex align-items-start justify-content-between flex-wrap gap-2">
      <div>
        {blog.isPending && <span role="status">Loading blog...</span>}
        {blog.isError && (isMissingBlog(blog.error)
          ? <span>This blog is unavailable.</span>
          : <BlogLoadError retry={() => void blog.refetch()} />)}
        {blog.data && !blog.data.isDraft && !blog.data.isScheduled && (
          <>
            <Link className="fw-semibold" href={{ pathname: blogPath(blog.data), query: { from: "/blogs/saved" } }}>
              {blog.data.title}
            </Link>
            <div className="small text-secondary"><BlogDate value={blog.data.publishedAt} /></div>
          </>
        )}
        {(blog.data?.isDraft || blog.data?.isScheduled) && <span>This blog is unavailable.</span>}
      </div>
      <BlogBookmark id={id} />
    </li>
  );
}

export default function SavedBlogs() {
  const bookmarks = useSavedBlogIds();
  const ids = bookmarks.data ?? [];
  return (
    <>
      <Link href="/blogs" className="d-inline-block mb-3">Back to blogs</Link>
      <section className="card card-body p-4">
        <h1 className="h4 mb-3">Saved blogs</h1>
        {bookmarks.isPending && <p role="status">Loading saved blogs...</p>}
        {bookmarks.isError && <BlogLoadError retry={() => void bookmarks.refetch()} />}
        {bookmarks.isSuccess && ids.length === 0 && <p className="mb-0">Bookmarked articles will appear here.</p>}
        <ul className="list-unstyled mb-0">{ids.map((id) => <SavedBlog id={id} key={id} />)}</ul>
      </section>
    </>
  );
}
