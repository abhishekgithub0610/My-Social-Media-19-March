import type { Metadata } from "next";
import { Suspense } from "react";
import BlogList from "@/features/blog/components/BlogList";

export const metadata: Metadata = { title: "Latest Blogs" };

export default function BlogsPage() {
  return <Suspense fallback={<p role="status">Loading blogs...</p>}><BlogList /></Suspense>;
}
