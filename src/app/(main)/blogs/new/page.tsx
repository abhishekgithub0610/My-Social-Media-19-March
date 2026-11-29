import type { Metadata } from "next";
import PublishBlogForm from "@/features/blog/components/PublishBlogForm";

export const metadata: Metadata = { title: "Write a blog" };

export default function NewBlogPage() {
  return <PublishBlogForm />;
}
