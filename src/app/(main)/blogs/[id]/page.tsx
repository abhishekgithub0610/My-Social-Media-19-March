import type { Metadata } from "next";
import { blogIdFromPath } from "@/features/blog/services/blogPaths";
import BlogArticle from "@/features/blog/components/BlogArticle";

export const metadata: Metadata = { title: "Blog" };

export default async function BlogPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string | string[]; edit?: string | string[] }>;
}) {
  const [{ id }, { from, edit }] = await Promise.all([params, searchParams]);
  const returnTo = typeof from === "string" && (from === "/blogs/manage" || from === "/blogs/saved" || from.startsWith("/blogs?"))
    ? from : "/blogs";

  return <BlogArticle key={blogIdFromPath(id)} id={blogIdFromPath(id)} returnTo={returnTo} initialEdit={edit === "1"} />;
}
