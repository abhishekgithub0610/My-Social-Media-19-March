"use client";

import { useState } from "react";
import { Card, CardBody, CardHeader, CardTitle } from "react-bootstrap";
import { BsImages } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import { useImageViewer } from "@/shared/components/ui/image-viewer/useImageViewer";
import { profilePhotoUrl, useProfilePhotos } from "../hooks/useProfilePhotos";
import styles from "./ProfilePhotos.module.css";

export default function ProfilePhotos({
  kind,
  id,
  picture,
  isOwner,
}: {
  kind: "user" | "page";
  id: string;
  picture?: string;
  isOwner: boolean;
}) {
  const viewerId = useAuthStore((state) => state.user?.id);
  const query = useProfilePhotos(kind, id, viewerId);
  const { openImages } = useImageViewer();
  const [expanded, setExpanded] = useState(false);
  const pictureUrl = profilePhotoUrl(picture);
  const photos = query.data?.pages.flatMap((page) => page.photos) ?? [];

  if (pictureUrl && !photos.some((photo) => photo.src === pictureUrl)) {
    photos.push({ id: "profile-picture", src: pictureUrl, alt: "Profile picture" });
  }

  const visiblePhotos = expanded ? photos : photos.slice(0, 6);
  const canExpand = photos.length > 6 || (photos.length > 0 && query.hasNextPage);

  return (
    <Card>
      <CardHeader className="border-0 pb-2 d-flex justify-content-between align-items-center gap-2">
        <CardTitle className="mb-0">Photos</CardTitle>
        {canExpand && (
          <button
            type="button"
            className="btn btn-primary-soft btn-sm"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show fewer" : "See all photos"}
          </button>
        )}
      </CardHeader>
      <CardBody className="pt-2">
        {visiblePhotos.length > 0 && (
          <div className={styles.grid}>
            {visiblePhotos.map((photo, index) => (
              <button
                className={styles.photo}
                key={photo.id}
                type="button"
                aria-label={`Open ${photo.alt.toLowerCase()} ${index + 1}`}
                onClick={() => openImages(photos, index)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- Media can be hosted on the API or object storage. */}
                <img src={photo.src} alt={photo.alt} loading="lazy" />
              </button>
            ))}
          </div>
        )}
        {query.isError && (
          <div className="d-flex align-items-center justify-content-between gap-2 mt-2">
            <span role="status">Unable to load photos.</span>
            <button className="btn btn-primary-soft btn-sm" type="button" onClick={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}>
              Retry
            </button>
          </div>
        )}
        {query.isPending && photos.length === 0 && (
          <div className={styles.empty} role="status">Loading photos…</div>
        )}
        {query.isSuccess && photos.length === 0 && (
          <div className={styles.empty}>
            <span className={styles.icon} aria-hidden="true"><BsImages /></span>
            <strong>No photos yet</strong>
            <span>{isOwner ? "Share a photo in a post to start your gallery." : "Shared photos will appear here."}</span>
          </div>
        )}
        {expanded && query.hasNextPage && !query.isFetchNextPageError && (
          <button
            type="button"
            className="btn btn-primary-soft btn-sm w-100 mt-3"
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? "Loading photos…" : "Load more photos"}
          </button>
        )}
      </CardBody>
    </Card>
  );
}
