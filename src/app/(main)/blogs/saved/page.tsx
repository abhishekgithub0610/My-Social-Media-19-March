import type { Metadata } from "next";
import SavedBlogs from "@/features/blog/components/SavedBlogs";

export const metadata: Metadata = { title: "Saved blogs" };

export default function SavedBlogsPage() {
  return <SavedBlogs />;
}
