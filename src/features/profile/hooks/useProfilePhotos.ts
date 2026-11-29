"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { queryKeys } from "@/config/queryKeys";
import { getFeed, getUserFeed } from "@/features/post/services/postApi";
import type { ViewerImage } from "@/shared/components/ui/image-viewer/useImageViewer";

const pageSize = 10;

export function profilePhotoUrl(path?: string | null) {
  const value = path?.trim();
  if (!value || value.endsWith("/")) return undefined;
  if (/^https?:\/\//i.test(value)) return value;

  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  try {
    return new URL(value.replace(/^\/+/, "/"), new URL(apiUrl || "", window.location.origin).origin + "/").href;
  } catch {
    return undefined;
  }
}

export function useProfilePhotos(kind: "user" | "page", id: string, viewerId?: string) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.profilePhotos, viewerId, kind, id],
    enabled: Boolean(id && viewerId),
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => {
      let page = pageParam;
      const photos: ViewerImage[] = [];
      let hasMore: boolean;

      do {
        const response = kind === "user"
          ? await getUserFeed(id, page, pageSize, signal)
          : await getFeed(page, pageSize, id, signal);
        if (!response.isSuccess || !response.result) {
          throw new Error("Unable to load photos");
        }

        const { items } = response.result;
        for (const post of items) {
          post.media?.forEach((media, index) => {
            if (media.type?.toLowerCase() !== "image") return;
            const src = profilePhotoUrl(media.url);
            if (src) photos.push({ id: `${post.id}-${index}`, src, alt: "Photo from a post" });
          });
        }

        // The page feed returns up to ten posts even when its hasMore flag is false.
        hasMore = kind === "page" ? items.length === pageSize : response.result.hasMore;
        page++;
      } while (hasMore && photos.length === 0);

      return { photos, nextPage: hasMore ? page : undefined };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
  });
}
