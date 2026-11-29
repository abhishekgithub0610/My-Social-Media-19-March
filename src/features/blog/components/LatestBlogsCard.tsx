"use client";

import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { Card, CardBody, CardHeader, CardTitle } from "react-bootstrap";
import { useAuthStore } from "@/features/account/store/authStore";
import { useBlogs } from "../hooks/useBlogs";
import { BlogDate, BlogLoadError, BlogSignIn } from "@/shared/components/ui/BlogDisplay";

export default function LatestBlogsCard() {
  const blogs = useBlogs(0, 4);
  const isSignedIn = useAuthStore((state) => Boolean(state.accessToken));

  return (
    <Card>
      <CardHeader className="pb-0 border-0">
        <CardTitle as="h2" className="h5 mb-0">Latest Blogs</CardTitle>
      </CardHeader>
      <CardBody>
        {!isSignedIn && <BlogSignIn />}
        {isSignedIn && blogs.isPending && <p role="status">Loading blogs…</p>}
        {blogs.isError && <BlogLoadError retry={() => void blogs.refetch()} />}
        {blogs.data?.items.length === 0 && <p>No blogs have been published yet.</p>}
        {blogs.data?.items.map((blog) => (
          <div className="mb-3 text-break" key={blog.id}>
            <h3 className="h6 mb-0"><Link href={blogPath(blog)}>{blog.title}</Link></h3>
            <small className="text-secondary"><BlogDate value={blog.publishedAt} /></small>
          </div>
        ))}
        <Link href="/blogs" className="btn btn-sm btn-primary-soft w-100">View all blogs</Link>
      </CardBody>
    </Card>
  );
}
