"use client";

import Link from "next/link";
import { useState } from "react";
import { Modal } from "react-bootstrap";
import BuddyRow from "@/features/buddies/components/BuddyRow";
import { useProfileLists, type ProfileList } from "@/features/profile/hooks/useProfileLists";

const labels = { posts: "Posts", followers: "Followers", following: "Following" };

export default function ProfileLists({ owner }: { owner: string }) {
  const [list, setList] = useState<ProfileList | null>(null);
  const { stats, connections, posts } = useProfileLists(owner, list);
  const counts = { posts: stats?.postCount, followers: stats?.followerCount, following: stats?.followingCount };
  const visible = (Object.keys(counts) as ProfileList[]).filter(key => counts[key] != null);
  if (!visible.length) return null;
  const active = list === "posts" ? posts : connections;
  const items = posts.data?.pages.flatMap(page => page.items);

  return (
    <div className="d-flex flex-wrap gap-3 mt-3 border-top pt-3">
      {visible.map(key => (
        <button type="button" key={key} className="btn btn-link p-0" onClick={() => setList(key)} aria-haspopup="dialog">
          <strong>{counts[key]}</strong> {labels[key]}
        </button>
      ))}
      {list && visible.includes(list) && (
        <Modal show centered scrollable onHide={() => setList(null)} aria-labelledby="profile-list">
          <Modal.Header closeButton><Modal.Title id="profile-list">{labels[list]}</Modal.Title></Modal.Header>
          <Modal.Body>
            {active.isError ? <p role="alert">This list is unavailable.</p>
              : active.isPending ? <p role="status">Loading…</p>
              : list === "posts" ? <>
                {items?.length ? items.map(post => (
                  <Link className="d-block py-2 border-bottom text-break" href={`/posts/${post.id}`} key={post.id}>
                    {post.content || "View post"}
                  </Link>
                )) : "No posts to show."}
                {posts.hasNextPage && <button className="btn btn-link" disabled={posts.isFetchingNextPage}
                  onClick={() => posts.fetchNextPage()}>Load more</button>}
              </> : connections.data?.length ? connections.data.map(buddy => <BuddyRow key={buddy.id} buddy={buddy} />)
                : "No people to show."}
          </Modal.Body>
        </Modal>
      )}
    </div>
  );
}
