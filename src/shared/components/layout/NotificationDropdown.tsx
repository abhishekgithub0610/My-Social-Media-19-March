"use client";

import { useState } from "react";
import { useAuthStore } from "@/features/account/store/authStore";

import { timeSince } from "@/shared/utils/formatters";

import clsx from "clsx";

import Image from "next/image";
import Link from "next/link";

import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Dropdown,
  DropdownMenu,
  DropdownToggle,
} from "react-bootstrap";

import { BsBellFill, BsCheck2 } from "react-icons/bs";
import FollowBackButton from "@/features/notification/components/FollowBackButton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
//sfdf
import {
  NotificationDto,
  NotificationType,
} from "@/features/notification/types/notification";

import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/features/notification/services/notificationApi";

const AVATAR_SIZE = 44;

// ==========================================================
// UNCHANGED / EXISTING IDEA
// Notification sentence is generated from structured data.
// ==========================================================

const getNotificationText = (notification: NotificationDto): string => {
  const actorName = notification.actor?.name ?? "Someone";

  switch (notification.type) {
    case NotificationType.PostLiked:
      return notification.pageName
        ? `${actorName} liked your post on ${notification.pageName} page`
        : `${actorName} liked your post`;

    case NotificationType.PostCommented:
      return notification.pageName
        ? `${actorName} commented on your post on ${notification.pageName} page`
        : `${actorName} commented on your post`;

    case NotificationType.CommentLiked:
      return `${actorName} liked your comment`;

    case NotificationType.UserFollowed:
      return `${actorName} started following you`;

    case NotificationType.PageFollowed:
      return notification.pageName
        ? `${actorName} followed ${notification.pageName}`
        : `${actorName} followed your page`;

    case NotificationType.Mentioned:
      return `${actorName} mentioned you`;

    case NotificationType.FriendRequest:
      return `${actorName} sent you a friend request`;

    case NotificationType.SlambookInvitation:
      return `${actorName} sent you a Slambook invitation`;
    case NotificationType.SlambookReminder:
      return `${actorName} reminded you about a Slambook invitation`;
    case NotificationType.SlambookFollowUp:
      return `${actorName} sent you Slambook follow-up questions`;
    case NotificationType.SlambookSubmitted:
      return `${actorName} completed your Slambook`;
    case NotificationType.SlambookDeclined:
      return `${actorName} declined your Slambook invitation`;
    case NotificationType.SlambookCancelled:
      return `${actorName} cancelled a Slambook invitation`;
    case NotificationType.CommentReplied:
      return `${actorName} replied to your comment`;

    default:
      return "New notification";
  }
};

function getSlambookSection(type: NotificationType) {
  switch (type) {
    case NotificationType.SlambookInvitation:
    case NotificationType.SlambookReminder:
    case NotificationType.SlambookFollowUp:
    case NotificationType.SlambookCancelled:
      return "received";
    case NotificationType.SlambookSubmitted:
      return "completed";
    case NotificationType.SlambookDeclined:
      return "sent";
    default:
      return undefined;
  }
}

type NotificationFilter = "all" | "unread";

const NotificationDropdown = ({ standalone = false }: { standalone?: boolean }) => {
  const queryClient = useQueryClient();
  const viewerId = useAuthStore((state) => state.isHydrated ? state.user?.id : undefined);

  // ========================================================
  // NEW
  // Controls All / Unread tabs.
  // ========================================================

  const [filter, setFilter] = useState<NotificationFilter>("all");

  // ========================================================
  // CHANGED
  // Query key includes filter.
  //
  // This means TanStack Query separately caches:
  // ["notifications", "all"]
  // ["notifications", "unread"]
  // ========================================================

  const {
    data: notificationResponse,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["notifications", viewerId, filter, standalone ? "page" : "dropdown"],
    enabled: Boolean(viewerId),

    queryFn: () => getNotifications(1, standalone ? 50 : 10, filter === "unread"),

    staleTime: 60 * 1000,
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
    retry: 1,
  });

  const notifications = notificationResponse?.result ?? [];

  // ========================================================
  // EXISTING
  // Real unread count from backend.
  // ========================================================

  const { data: unreadCountResponse } = useQuery({
    queryKey: ["notification-unread-count", viewerId],
    enabled: Boolean(viewerId),

    queryFn: getUnreadNotificationCount,

    staleTime: 60 * 1000,
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
    retry: 1,
  });

  const unreadCount = unreadCountResponse?.result?.count ?? 0;

  // ========================================================
  // NEW
  // Helper because both mutations need to refresh the same
  // notification-related queries.
  // ========================================================

  const refreshNotifications = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      }),

      queryClient.invalidateQueries({
        queryKey: ["notification-unread-count", viewerId],
    enabled: Boolean(viewerId),
      }),
    ]);
  };

  // ========================================================
  // EXISTING
  // Mark individual notification read.
  // ========================================================

  const markAsReadMutation = useMutation({
    mutationFn: markNotificationAsRead,

    onSuccess: refreshNotifications,
  });

  // ========================================================
  // EXISTING
  // Mark every notification read.
  // ========================================================

  const markAllAsReadMutation = useMutation({
    mutationFn: markAllNotificationsAsRead,

    onSuccess: refreshNotifications,
  });

  // ========================================================
  // NEW
  // Dedicated ✓ action.
  //
  // stopPropagation is important because later clicking the
  // row itself can navigate to the post/comment.
  // ========================================================

  const handleMarkAsRead = (
    event: React.MouseEvent,
    notification: NotificationDto,
  ) => {
    event.stopPropagation();

    if (notification.isRead || markAsReadMutation.isPending) {
      return;
    }

    markAsReadMutation.mutate(notification.id);
  };

  const panel = (
    <Card className="border-0">
      {/* ===================================================
      CHANGED
      Numeric unread badge.
     =================================================== */}

      {/* =================================================
          CHANGED
          Header + mark all read.
         ================================================= */}

      <CardHeader className="border-0 bg-body pt-3 px-3 pb-2">
        <div className="d-flex justify-content-between align-items-center">
          <h5 className="m-0 fw-bold">Notifications</h5>

          {unreadCount > 0 && (
            <Button
              variant="link"
              className="small p-0 text-decoration-none"
              disabled={markAllAsReadMutation.isPending}
              onClick={() => markAllAsReadMutation.mutate()}
            >
              {markAllAsReadMutation.isPending
                ? "Marking..."
                : "Mark all as read"}
            </Button>
          )}
        </div>

        {/* ===============================================
            NEW
            All / Unread filter tabs.
           =============================================== */}

        <div className="d-flex gap-2 mt-3">
          <Button
            size="sm"
            variant={filter === "all" ? "primary" : "light"}
            className="rounded-pill px-3"
            onClick={() => setFilter("all")}
          >
            All
          </Button>

          <Button
            size="sm"
            variant={filter === "unread" ? "primary" : "light"}
            className="rounded-pill px-3"
            onClick={() => setFilter("unread")}
          >
            Unread
            {unreadCount > 0 && <span className="ms-1">{unreadCount}</span>}
          </Button>
        </div>
      </CardHeader>

      <CardBody
        className="p-0"
        style={{
          maxHeight: standalone ? undefined : "500px",
          overflowY: "auto",
        }}
      >
        {/* UNCHANGED IDEA — loading */}

        {isLoading && (
          <div className="text-center p-4 text-muted small">
            Loading notifications...
          </div>
        )}

        {/* UNCHANGED IDEA — error */}

        {isError && (
          <div className="text-center p-4 text-danger small">
            Unable to load notifications
          </div>
        )}

        {/* =================================================
            CHANGED
            Better empty message based on active tab.
           ================================================= */}

        {!isLoading && !isError && notifications.length === 0 && (
          <div className="text-center py-5 px-3">
            <BsBellFill size={25} className="text-muted mb-2" />

            <p className="mb-0 fw-semibold">
              {filter === "unread"
                ? "You're all caught up"
                : "No notifications yet"}
            </p>

            <small className="text-muted">
              {filter === "unread"
                ? "You have no unread notifications."
                : "New activity will appear here."}
            </small>
          </div>
        )}

        {!isLoading && !isError && notifications.length > 0 && (
          <div>
            {notifications.map((notification) => {
              const slambookSection = getSlambookSection(notification.type);
              return (
              <div
                key={notification.id}
                // =====================================
                // NEW
                // Strong visual distinction:
                //
                // unread → subtle background
                // read   → normal background
                // =====================================

                className={clsx(
                  "d-flex align-items-start position-relative px-3 py-3 border-bottom",
                  {
                    "bg-light": !notification.isRead,
                  },
                )}
                style={{
                  cursor: "pointer",
                }}
              >
                {/* ===================================
                        NEW
                        Explicit unread indicator.
                       =================================== */}

                {!notification.isRead && (
                  <span
                    className="position-absolute bg-primary rounded-circle"
                    style={{
                      width: "8px",
                      height: "8px",
                      left: "5px",
                      top: "50%",
                      transform: "translateY(-50%)",
                    }}
                  />
                )}

                {/* ===================================
                        CHANGED
                        Existing API media convention.
                       =================================== */}

                <div className="avatar flex-shrink-0">
                  {notification.actor?.avatar ? (
                    <Image
                      className="avatar-img rounded-circle"
                      src={`http://localhost:7120/${notification.actor.avatar}`}
                      alt={notification.actor.name}
                      width={AVATAR_SIZE}
                      height={AVATAR_SIZE}
                      unoptimized
                    />
                  ) : (
                    <div
                      className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                      style={{
                        width: AVATAR_SIZE,
                        height: AVATAR_SIZE,
                      }}
                    >
                      {notification.actor?.name?.charAt(0).toUpperCase() ??
                        "?"}
                    </div>
                  )}
                </div>

                {/* ===================================
                        CHANGED
                        Notification body.
                       =================================== */}

                <div className="ms-3 flex-grow-1 pe-2">
                  <p
                    className={clsx("small mb-1", {
                      "fw-semibold": !notification.isRead,
                    })}
                  >
                    {slambookSection ? (
                      <Link
                        href={`/slambook?section=${slambookSection}`}
                        onClick={(event) => handleMarkAsRead(event, notification)}
                      >
                        {getNotificationText(notification)}
                      </Link>
                    ) : getNotificationText(notification)}
                  </p>

                  <small
                    className={clsx({
                      "text-primary fw-semibold": !notification.isRead,

                      "text-muted": notification.isRead,
                    })}
                  >
                    {timeSince(notification.createdAt)}
                  </small>
                  {notification.type === NotificationType.UserFollowed && notification.actor && (
                    <FollowBackButton
                      actorId={notification.actor.id}
                      actorName={notification.actor.name}
                      isFollowing={notification.isFollowingActor === true}
                    />
                  )}
                </div>

                {/* ===================================
                        NEW
                        ✓ button only appears for unread.

                        User can clear notification without
                        being forced to open the post.
                       =================================== */}

                {!notification.isRead && (
                  <Button
                    variant="light"
                    size="sm"
                    title="Mark as read"
                    aria-label="Mark notification as read"
                    className="rounded-circle p-1 flex-shrink-0"
                    disabled={markAsReadMutation.isPending}
                    onClick={(event) =>
                      handleMarkAsRead(event, notification)
                    }
                  >
                    <BsCheck2 size={18} />
                  </Button>
                )}
              </div>
              );
            })}
          </div>
        )}
      </CardBody>

      {/* =================================================
          CHANGED
          Use an actual notifications route eventually.
         ================================================= */}

      {!standalone && <CardFooter className="text-center bg-body border-0 py-3">
        <Link
          href="/notifications"
          className="btn btn-primary-soft btn-sm w-100"
        >
          See all notifications
        </Link>
      </CardFooter>}
    </Card>
  );

  if (standalone) return panel;

  return (
    <Dropdown as="li" autoClose="outside" className="nav-item ms-2" drop="down" align="end">
      <DropdownToggle className="content-none nav-link bg-light icon-md btn btn-light p-0 position-relative" aria-label="Notifications">
        <BsBellFill size={15} />
        {unreadCount > 0 && (
          <span
            className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
            style={{ fontSize: "9px", minWidth: "18px" }}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </DropdownToggle>
      <DropdownMenu
        className="dropdown-animation dropdown-menu-end p-0 shadow-lg border-0"
        style={{ width: "390px", maxWidth: "95vw" }}
      >
        {panel}
      </DropdownMenu>
    </Dropdown>
  );
};

export default NotificationDropdown;
