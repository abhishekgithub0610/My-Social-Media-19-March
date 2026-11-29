"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import Link from "next/link";
import { blogPath } from "../services/blogPaths";
import { BsThreeDots } from "react-icons/bs";
import { useBuddies } from "@/features/buddies/hooks/useBuddies";
import BuddyAvatar from "@/features/buddies/components/BuddyAvatar";
import FollowBuddyButton from "@/shared/components/ui/FollowBuddyButton";
import { BlogDate, BlogLoadError } from "@/shared/components/ui/BlogDisplay";
import type { BlogPage } from "../services/blogApi";

type Props = {
  recent: UseQueryResult<BlogPage>;
  category?: string;
  tag?: string;
  listUrl: string;
  onSelectCategory: (category?: string) => void;
  onSelectTag: (tag?: string) => void;
};

function BlogFilterCard({
  recent,
  category,
  onSelectCategory,
  title,
}: {
  recent: UseQueryResult<BlogPage>;
  category?: string;
  onSelectCategory: (value?: string) => void;
  title: "Categories" | "Tags";
}) {
  const isCategories = title === "Categories";
  const options = (isCategories ? recent.data?.categories : recent.data?.tags) ?? [];
  const label = title.toLowerCase();
  const headingId = `blog-${label}-heading`;

  return (
    <div className="col-sm-6 col-lg-12">
      <section className="card p-0" aria-labelledby={headingId}>
        <div className="card-header pb-0 border-0"><h2 id={headingId} className="h5 mb-0">{title}</h2></div>
        <div className="card-body">
          {recent.isPending && <p role="status" className="small mb-0">Loading {label}...</p>}
          {recent.isError && <p role="status" className="small mb-0">{title} unavailable.</p>}
          {recent.isSuccess && options.length === 0 && (
            <div className="small">
              <p className="mb-0">No {label} yet.</p>
              {recent.data.canPublish && (
                <>
                  <p className="mt-2 mb-1">
                    {isCategories
                      ? "Add a category to a published blog to show it here."
                      : "Add tags to a published blog to show them here."}
                  </p>
                  <Link href="/blogs/manage">Manage blogs</Link>
                </>
              )}
            </div>
          )}
          {options.length > 0 && (
            <ul className="list-unstyled d-flex flex-wrap gap-2 mb-0">
              {isCategories && (
                <li>
                  <button
                    type="button"
                    className={`btn btn-sm ${!category ? "btn-primary" : "btn-outline-light border text-secondary"}`}
                    aria-controls="latest-blogs"
                    aria-pressed={!category}
                    onClick={() => onSelectCategory()}
                  >All categories</button>
                </li>
              )}
              {options.map((option) => (
                <li key={option}>
                  <button
                    type="button"
                    className={`btn btn-sm ${category === option ? "btn-primary" : "btn-outline-light border text-secondary"}`}
                    aria-controls="latest-blogs"
                    aria-pressed={category === option}
                    onClick={() => onSelectCategory(!isCategories && category === option ? undefined : option)}
                  >{option}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}


export default function BlogSidebar({ recent, category, tag, listUrl, onSelectCategory, onSelectTag }: Props) {
  const buddies = useBuddies("suggestions");
  const suggestions = buddies.data?.filter((buddy) => !buddy.isOwner).slice(0, 3) ?? [];

  return (
    <aside aria-label="Blog sidebar" className="col-lg-4">
      <div className="row g-4">
        <div className="col-sm-6 col-lg-12">
          <section className="card p-0">
            <div className="card-header pb-0 border-0"><h2 className="h5 mb-0">Recent posts</h2></div>
            <div className="card-body">
              {recent.isPending && <p className="small mb-0" role="status">Loading recent posts...</p>}
              {recent.isError && <BlogLoadError retry={() => void recent.refetch()} />}
              {recent.data?.items.length === 0 && <p className="small mb-0">No recent posts yet.</p>}
              {recent.data?.items.map((blog) => (
                <div className="mb-3 text-break" key={blog.id}>
                  <h3 className="h6 mb-0"><Link href={{ pathname: blogPath(blog), query: { from: listUrl } }} className="text-reset">{blog.title}</Link></h3>
                  <small className="text-secondary"><BlogDate value={blog.publishedAt} showIcon={false} /></small>
                </div>
              ))}
              {Boolean(recent.data?.items.length) && (
                <Link href="/blogs#latest-blogs" className="d-inline-flex gap-2 align-items-center small text-reset">
                  <BsThreeDots className="text-secondary" size={19} aria-hidden="true" />
                  View all latest blogs
                </Link>
              )}
            </div>
          </section>
        </div>
        <BlogFilterCard title="Categories" recent={recent} category={category} onSelectCategory={onSelectCategory} />
        <BlogFilterCard title="Tags" recent={recent} category={tag} onSelectCategory={onSelectTag} />
        <div className="col-sm-6 col-lg-12">
          <section className="card p-0">
            <div className="card-header pb-0 border-0"><h2 className="h5 mb-0">Who to follow</h2></div>
            <div className="card-body">
              {buddies.isPending && <p className="small mb-0" role="status">Loading suggestions...</p>}
              {buddies.isError && <p className="small mb-0" role="status">Suggestions unavailable.</p>}
              {buddies.isSuccess && suggestions.length === 0 && <p className="small mb-0">No suggestions right now.</p>}
              <div className="vstack gap-3">
                {suggestions.map((buddy) => (
                  <div key={buddy.id} className="hstack gap-2">
                    <BuddyAvatar buddy={buddy} />
                    <div className="flex-grow-1 overflow-hidden">
                      <Link href={`/buddies/${buddy.id}`} className="h6 mb-0 d-block text-truncate">{buddy.displayName}</Link>
                      {buddy.aboutBuddy && <p className="small text-secondary text-truncate mb-0">{buddy.aboutBuddy}</p>}
                    </div>
                    <FollowBuddyButton buddy={buddy} compactLabel={buddy.displayName} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}
