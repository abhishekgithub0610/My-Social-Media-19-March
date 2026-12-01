"use client";

import { useState } from "react";
import { Button, Card, CardBody, Col } from "react-bootstrap";
import Feeds from "@/features/post/components/Feeds";
import { useSavedPosts } from "@/features/post/hooks/useSavedPosts";
import { postMediaUrl } from "@/features/post/services/postMediaUrl";
import { useAuthStore } from "@/features/account/store/authStore";
import type { SocialPostType } from "@/types/data";
import type { PostFeedDto } from "@/features/post/types/post";

const mapSavedPost = (post: PostFeedDto): SocialPostType => {
  const firstMedia = post.media?.find((item) => item.url);
  const media = (post.media ?? [])
    .filter((item) => item.type !== "video" && Boolean(item.url))
    .map((item, index) => ({
      id: `${post.id}-${index}`,
      src: postMediaUrl(item.url),
      alt: `Post image ${index + 1}`,
    }));

  return {
    id: post.id,
    caption: post.content,
    image: firstMedia?.url
      ? postMediaUrl(firstMedia.url)
      : undefined,
    isVideo: firstMedia?.type === "video",
    createdAt: new Date(post.createdAt),
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    isLiked: post.isLikedByCurrentUser,
    isSaved: true,
    socialUser: {
      id: post.user.id,
      name: post.user.name,
      avatar: post.user.avatar,
    },
    pageinfo: post.pageDetails
      ? {
          id: post.pageDetails.id,
          name: post.pageDetails.name,
          avatar: post.pageDetails.avatar,
          isFollowing: post.pageDetails.isFollowing,
          pageType: post.pageDetails.pageType,
          followType: post.pageDetails.followType,
        }
      : undefined,
    media,
  };
};

function SavedPostList({ userId }: { userId: string }) {
  const query = useSavedPosts(userId);
  const pages = query.data?.pages;
  const [previousPages, setPreviousPages] = useState<typeof pages>(undefined);
  const [posts, setPosts] = useState<SocialPostType[]>([]);

  if (pages !== previousPages) {
    setPreviousPages(pages);
    const appended = previousPages && pages && pages.length > previousPages.length &&
      previousPages.every((page, index) => pages[index] === page);
    const incoming = appended ? pages.slice(previousPages.length) : pages ?? [];

    setPosts((current) => {
      const byId = new Map((appended ? current : []).map((post) => [post.id, post]));
      for (const page of incoming) {
        for (const post of page.items) {
          if (!byId.has(post.id)) byId.set(post.id, mapSavedPost(post));
        }
      }
      return [...byId.values()];
    });
  }

  if (query.isPending) {
    return <p className="text-center text-muted py-5" role="status">Loading saved posts…</p>;
  }

  if (query.isError && !query.data) {
    return (
      <Card>
        <CardBody className="text-center py-5">
          <p role="alert">Could not load saved posts.</p>
          <Button variant="outline-primary" onClick={() => void query.refetch()} disabled={query.isFetching}>
            Try again
          </Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <>
      {posts.length > 0 ? (
        <Feeds posts={posts} setPosts={setPosts} feedType="saved" />
      ) : (
        <Card>
          <CardBody className="text-center text-muted py-5">
            No saved posts yet. Use a post’s menu to save it for later.
          </CardBody>
        </Card>
      )}
      {query.isError && (
        <p className="text-center text-danger mb-0" role="alert">
          {query.isFetchNextPageError ? "Could not load more saved posts." : "Could not refresh saved posts."}
        </p>
      )}
      {(query.hasNextPage || query.isRefetchError) && (
        <div className="text-center">
          <Button
            variant="outline-primary"
            onClick={() => void (query.isRefetchError ? query.refetch() : query.fetchNextPage({ cancelRefetch: false }))}
            disabled={query.isFetching}
          >
            {query.isFetchingNextPage ? "Loading…" : query.isError ? "Try again" : "Load more"}
          </Button>
        </div>
      )}
    </>
  );
}

export default function SavedPosts() {
  const { user, isHydrated } = useAuthStore();

  return (
    <Col md={12} className="vstack gap-4">
      <h2 className="h4 mb-0">Saved Posts</h2>
      {!isHydrated ? (
        <p className="text-center text-muted py-5" role="status">Loading saved posts…</p>
      ) : user?.id ? (
        <SavedPostList key={user.id} userId={user.id} />
      ) : (
        <p className="text-center text-muted py-5">Sign in to view your saved posts.</p>
      )}
    </Col>
  );
}
