"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { useRelatedBlogs } from "../hooks/useBlogs";
import type { Blog } from "../services/blogApi";

export default function RelatedBlogs({ blog, returnTo }: { blog: Blog; returnTo: string }) {
  const related = useRelatedBlogs(blog);
  if (!related.data?.length) return null;

  return (
    <section className="card card-body p-4 mt-4" aria-labelledby="related-blogs-title">
      <h2 className="h5 mb-3" id="related-blogs-title">Related posts</h2>
      <ul className="list-unstyled mb-0">
        {related.data.map((post) => (
          <li key={post.id} className="border-top pt-2 pb-2">
            <Link className="fw-semibold" href={{ pathname: blogPath(post), query: { from: returnTo } }}>{post.title}</Link>
            {post.summary && <p className="small text-secondary mb-0">{post.summary}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
