import type { Metadata } from "next";
import BlogManagement from "@/features/blog/components/BlogManagement";

export const metadata: Metadata = { title: "Manage blogs" };

export default function ManageBlogsPage() {
  return <BlogManagement />;
}
