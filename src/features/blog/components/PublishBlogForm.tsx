"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { useRouter } from "next/navigation";
import { BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import { useBlogs } from "../hooks/useBlogs";
import BlogEditor from "./BlogEditor";

export default function PublishBlogForm() {
  const access = useBlogs(0, 1);
  const router = useRouter();

  return (
    <>
      <Link href="/blogs" className="d-inline-block mb-3">All blogs</Link>
      <section className="card card-body p-4">
        <h1 className="h4 mb-4">Write a blog</h1>
        {access.isPending && <p role="status">Checking publishing access…</p>}
        {access.isError && <BlogLoadError retry={() => void access.refetch()} />}
        {access.data?.canPublish === false && <p>Only admins can publish blogs.</p>}
        {access.data?.canPublish && (
          <BlogEditor onSaved={(blog) => router.replace(blog.isDraft || blog.isScheduled ? blogPath(blog) + "?from=%2Fblogs%2Fmanage" : blogPath(blog))} />
        )}
      </section>
    </>
  );
}
