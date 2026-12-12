"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import Link from "next/link";
import { useAuthStore } from "@/features/account/store/authStore";
import { getPostDetail } from "../services/postApi";
import { postMediaUrl } from "../services/postMediaUrl";
import type { PostDetailComment } from "../types/post";

function CommentList({ comments }: { comments: PostDetailComment[] }) {
  return (
    <ul className="list-unstyled mb-0">
      {comments.map((comment) => (
        <li key={comment.id} className="border-top py-2">
          <strong>{comment.socialUser.name}</strong>
          <p className="mb-0 text-break">{comment.comment}</p>
          {comment.children.length > 0 && <div className="ps-3 pt-2"><CommentList comments={comment.children} /></div>}
        </li>
      ))}
    </ul>
  );
}

export default function PostDetail({ id }: { id: string }) {
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.isHydrated);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["post-detail", user?.id, id],
    queryFn: ({ signal }) => getPostDetail(id, signal),
    enabled: Boolean(user),
    retry: false,
  });

  if (!hydrated) return <div className="container py-4"><p role="status">Loading post…</p></div>;
  if (!user) return <div className="container py-4"><Link href="/sign-in">Sign in</Link> to view this post.</div>;
  if (isPending) return <div className="container py-4"><p role="status">Loading post…</p></div>;
  if (isAxiosError(error) && error.response?.status === 404) {
    return <div className="container py-4"><h1 className="h4">Post unavailable</h1></div>;
  }
  if (!data) {
    return <div className="container py-4"><p role="alert">Could not load the post. <button type="button" className="btn btn-link p-0" onClick={() => refetch()}>Retry</button></p></div>;
  }

  const { post, comments } = data;
  return (
    <div className="container py-4" style={{ maxWidth: 760 }}>
      <article className="card">
        <div className="card-body">
          <h1 className="h5">{post.author}</h1>
          <time className="small text-body-secondary" dateTime={post.createdAt}>
            {new Date(post.createdAt).toLocaleString()}
          </time>
          {post.content && <p className="mt-3 text-break" style={{ whiteSpace: "pre-wrap" }}>{post.content}</p>}
          {post.media.map((media) => {
            const src = postMediaUrl(media.url);
            return media.type.toLowerCase().startsWith("video") ? (
              <video key={media.url} controls preload="metadata" className="w-100 rounded mb-2" src={src} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={media.url} className="d-block img-fluid rounded mb-2" src={src} alt="Post attachment" />
            );
          })}
          <section aria-labelledby="post-comments" className="mt-4">
            <h2 id="post-comments" className="h6">Comments</h2>
            {comments.length ? <CommentList comments={comments} /> : <p className="mb-0 text-body-secondary">No comments yet.</p>}
          </section>
        </div>
      </article>
    </div>
  );
}
