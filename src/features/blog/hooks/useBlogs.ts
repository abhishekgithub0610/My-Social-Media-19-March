import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useAuthStore } from "@/features/account/store/authStore";
import { blogCoverUrl, deleteBlog, getBlog, getPrivateBlogCover, listBlogs, listRelatedBlogs, publishBlog, updateBlog, type Blog, type BlogDraft, type BlogFilters } from "../services/blogApi";

const blogKeys = {
  lists: ["blogs", "list"] as const,
  detail: (id: string) => ["blogs", "detail", id] as const,
};

function useBlogSession() {
  const userId = useAuthStore((state) => state.user?.id);
  const role = useAuthStore((state) => state.user?.role);
  const hasToken = useAuthStore((state) => Boolean(state.accessToken));
  return { userId, role, hasToken };
}

export function useBlogs(offset: number, limit: number, filters?: BlogFilters, enabled = true) {
  const { userId, role, hasToken } = useBlogSession();
  return useQuery({
    queryKey: [...blogKeys.lists, userId, role, offset, limit, filters],
    queryFn: ({ signal }) => listBlogs(offset, limit, signal, filters),
    enabled: hasToken && enabled,
  });
}

export function useBlog(id: string) {
  const { userId, role, hasToken } = useBlogSession();
  return useQuery({
    queryKey: [...blogKeys.detail(id), userId, role],
    queryFn: ({ signal }) => getBlog(id, signal),
    enabled: hasToken,
    retry: (failureCount, error) =>
      !isMissingBlog(error) && failureCount < 2,
  });
}

export function isMissingBlog(error: unknown) {
  return isAxiosError(error) && [400, 404].includes(error.response?.status ?? 0);
}

export function useSaveBlog(id?: string) {
  const queryClient = useQueryClient();
  const { userId, role } = useBlogSession();

  return useMutation({
    mutationFn: (draft: BlogDraft) => id ? updateBlog(id, draft) : publishBlog(draft),
    onSuccess: async (blog) => {
      const detailKey = [...blogKeys.detail(blog.id), userId, role];
      await queryClient.cancelQueries({ queryKey: detailKey });
      queryClient.setQueryData(detailKey, blog);
      void queryClient.invalidateQueries({ queryKey: blogKeys.lists });
    },
  });
}

export function useDeleteBlog(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => deleteBlog(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: blogKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: blogKeys.lists });
    },
  });
}

export function useBlogCoverUrl(blog?: Pick<Blog, "id" | "coverImageName" | "isDraft" | "isScheduled">) {
  const { userId, role, hasToken } = useBlogSession();
  const id = blog?.id;
  const name = blog?.coverImageName;
  const isPrivate = Boolean(name?.startsWith("draft-") && (blog?.isDraft || blog?.isScheduled));
  const cover = useQuery({
    queryKey: ["blogs", "cover", userId, role, id, name],
    queryFn: ({ signal }) => getPrivateBlogCover(id ?? "", signal),
    enabled: isPrivate && hasToken && Boolean(id),
    retry: false,
    gcTime: 60000,
  });

  if (isPrivate) return cover.data;
  return id && name ? blogCoverUrl(name, id) : undefined;
}


export function useRelatedBlogs(blog: Blog) {
  const { userId, role, hasToken } = useBlogSession();
  const hasLabels = Boolean(blog.tags?.length || blog.categories?.length || blog.category);
  return useQuery({
    queryKey: [...blogKeys.lists, "related", userId, role, blog.id],
    enabled: hasToken && !blog.isDraft && !blog.isScheduled && hasLabels,
    queryFn: ({ signal }) => listRelatedBlogs(blog.id, signal),
    staleTime: 60000,
  });
}
