import { baseClient } from "@/shared/api/baseClient";

export type BlogSummary = {
  id: string;
  title: string;
  summary: string;
  publishedAt: string;
  updatedAt?: string | null;
  category?: string | null;
  categories?: string[];
  coverImageName?: string | null;
  isDraft?: boolean;
  isScheduled?: boolean;
};

export type Blog = BlogSummary & { body: string; isHtml: boolean; tags?: string[] };
export type BlogDraft = Pick<Blog, "title" | "summary" | "body" | "isHtml" | "category" | "categories" | "tags" | "isDraft"> & {
  coverPhoto?: File;
  scheduledAt?: string;
  removeCover?: boolean;
};

export type BlogFilters = {
  category?: string;
  tag?: string;
  search?: string;
  manage?: boolean;
  status?: "draft" | "scheduled" | "published";
};

export type BlogPage = {
  items: BlogSummary[];
  hasMore: boolean;
  canPublish: boolean;
  supportsScheduling?: boolean;
  categories?: string[];
  tags?: string[];
};

export async function listBlogs(offset: number, limit: number, signal: AbortSignal, filters?: BlogFilters) {
  const { data } = await baseClient.get<BlogPage>("/blogs", {
    params: { offset, limit, ...filters },
    signal,
  });
  return data;
}

export async function getBlog(id: string, signal: AbortSignal) {
  const { data } = await baseClient.get<Blog>(`/blogs/${encodeURIComponent(id)}`, { signal });
  return data;
}

function blogPayload({ coverPhoto, ...body }: BlogDraft) {
  if (!coverPhoto) return body;

  const form = new FormData();
  form.append("title", body.title);
  form.append("summary", body.summary);
  form.append("body", body.body);
  form.append("isHtml", String(body.isHtml));
  form.append("isDraft", String(Boolean(body.isDraft)));
  if (body.scheduledAt) form.append("scheduledAt", body.scheduledAt);
  if (body.category) form.append("category", body.category);
  for (const category of body.categories ?? []) form.append("categories", category);
  if (body.tags) {
    form.append("replaceTags", "true");
    for (const tag of body.tags) form.append("tags", tag);
  }
  form.append("coverPhoto", coverPhoto);
  return form;
}

export async function publishBlog(draft: BlogDraft) {
  const { data } = await baseClient.post<Blog>("/blogs", blogPayload(draft));
  return data;
}

export async function updateBlog(id: string, draft: BlogDraft) {
  const { data } = await baseClient.put<Blog>(`/blogs/${encodeURIComponent(id)}`, blogPayload(draft));
  return data;
}

export async function deleteBlog(id: string) {
  await baseClient.delete(`/blogs/${encodeURIComponent(id)}`);
}

export function blogCoverUrl(name: string, id: string) {
  const api = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/$/, "");
  if (name.startsWith("draft-")) return `${api}/blogs/${encodeURIComponent(id)}/cover`;

  const root = api.replace(/\/?api$/i, "");
  return `${root}/images/blogs/${encodeURIComponent(name)}`;
}

export async function getPrivateBlogCover(id: string, signal: AbortSignal) {
  const { data } = await baseClient.get<Blob>(`/blogs/${encodeURIComponent(id)}/cover`, {
    responseType: "blob",
    signal,
  });

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(data);
  });
}

export async function listBlogBookmarks(signal: AbortSignal) {
  const { data } = await baseClient.get<string[]>("/blogs/saved", { signal });
  return data;
}

export async function setBlogBookmark(id: string, saved: boolean, signal?: AbortSignal) {
  const url = `/blogs/${encodeURIComponent(id)}/bookmark`;
  if (saved) await baseClient.put(url, undefined, { signal });
  else await baseClient.delete(url, { signal });
}

export type BlogRevision = {
  id: string;
  changedAt: string;
  editedBy?: string | null;
  content: Pick<Blog, "title" | "summary" | "body" | "isHtml"> & { categories: string[]; tags: string[] };
};

export async function listBlogRevisions(id: string, offset: number, signal: AbortSignal) {
  const { data } = await baseClient.get<{ items: BlogRevision[]; hasMore: boolean }>(
    `/blogs/${encodeURIComponent(id)}/revisions`, { params: { offset }, signal },
  );
  return data;
}

export async function listRelatedBlogs(id: string, signal: AbortSignal) {
  const { data } = await baseClient.get<BlogSummary[]>(`/blogs/${encodeURIComponent(id)}/related`, { signal });
  return data;
}
