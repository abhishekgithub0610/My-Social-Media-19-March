"use client";

import { useChangeBlogBookmark, useSavedBlogIds } from "../hooks/useBlogBookmarks";

export default function BlogBookmark({ id }: { id: string }) {
  const bookmarks = useSavedBlogIds();
  const change = useChangeBlogBookmark();
  const saved = bookmarks.data?.includes(id) ?? false;
  return (
    <div>
      <button type="button" className="btn btn-sm btn-outline-primary" aria-pressed={saved}
        disabled={!bookmarks.data || change.isPending}
        onClick={() => change.mutate({ id, saved: !saved })}>
        {change.isPending ? "Saving..." : saved ? "Bookmarked" : "Bookmark"}
      </button>
      {(bookmarks.isError || change.isError) && (
        <span className="small text-danger ms-2" role="status">Could not sync this bookmark.</span>
      )}
    </div>
  );
}
