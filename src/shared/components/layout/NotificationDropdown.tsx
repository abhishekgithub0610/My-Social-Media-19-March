"use client";

import { useNotification } from "@/features/notification/hooks/useNotification";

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

import {
  NotificationDto,
  NotificationType,
} from "@/features/notification/types/notification";

import styles from "./NotificationDropdown.module.css";

const AVATAR_SIZE = 48;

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

const NotificationDropdown = ({ standalone = false }: { standalone?: boolean }) => {
  const {
    notifications,
    isLoading,
    isError,
    unreadCount,
    markAsReadMutation,
    markAllAsReadMutation,
  } = useNotification(standalone);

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

  const Heading = standalone ? "h1" : "h2";
  const panel = (
    <Card>
      <CardHeader className={clsx("px-3 py-3", standalone && "border-0")}>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div className="d-flex align-items-center gap-2">
            <Heading className={clsx("mb-0", standalone ? "h5" : "h6")}>
              Notifications
            </Heading>
            {unreadCount > 0 && (
              <span className="badge bg-danger bg-opacity-10 text-danger fw-normal">
                {unreadCount} new
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="link"
              size="sm"
              className="p-0 text-decoration-none"
              disabled={markAllAsReadMutation.isPending}
              onClick={() => markAllAsReadMutation.mutate()}
            >
              {markAllAsReadMutation.isPending ? "Marking..." : "Mark all as read"}
            </Button>
          )}
        </div>

      </CardHeader>

      <CardBody className={clsx("p-2", !standalone && styles.scrollBody)}>
        {isLoading && (
          <div role="status" className="text-center p-4 text-muted small">
            Loading notifications...
          </div>
        )}

        {isError && (
          <div role="alert" className="text-center p-4 text-danger small">
            Unable to load notifications
          </div>
        )}

        {(markAsReadMutation.isError || markAllAsReadMutation.isError) && (
          <div role="alert" className="px-2 py-1 text-danger small">
            Unable to mark notifications as read. Try again.
          </div>
        )}

        {!isLoading && !isError && notifications.length === 0 && (
          <div className="text-center py-5 px-3">
            <BsBellFill size={25} className="text-muted mb-2" />
            <p className="mb-0 fw-semibold">No notifications yet</p>
            <small className="text-muted">New activity will appear here.</small>
          </div>
        )}

        {!isLoading && !isError && notifications.length > 0 && (
          <ul className="list-unstyled d-grid gap-1 mb-0">
            {notifications.map((notification) => {
              const slambookSection = getSlambookSection(notification.type);

              return (
                <li
                  key={notification.id}
                  className={clsx("position-relative rounded p-3", styles.row, {
                    [styles.unread]: !notification.isRead,
                  })}
                >
                  <div className={styles.avatar} aria-hidden="true">
                    {notification.actor?.avatar ? (
                      <Image
                        className="rounded-circle object-fit-cover"
                        src={`http://localhost:7120/${notification.actor.avatar}`}
                        alt=""
                        width={AVATAR_SIZE}
                        height={AVATAR_SIZE}
                        unoptimized
                      />
                    ) : (
                      <span className="w-100 h-100 rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold">
                        {notification.actor?.name?.charAt(0).toUpperCase() || "?"}
                      </span>
                    )}
                  </div>
                  <div className={styles.message}>
                    <p className="small mb-0">
                      {slambookSection ? (
                        <Link
                          href={`/slambook?section=${slambookSection}`}
                          onClick={(event) => handleMarkAsRead(event, notification)}
                        >
                          {getNotificationText(notification)}
                        </Link>
                      ) : getNotificationText(notification)}
                    </p>
                    {notification.type === NotificationType.UserFollowed && notification.actor && (
                      <FollowBackButton
                        actorId={notification.actor.id}
                        actorName={notification.actor.name}
                        isFollowing={notification.isFollowingActor === true}
                      />
                    )}
                  </div>

                  <div className={clsx(styles.metadata, standalone && styles.pageMetadata)}>
                    <time dateTime={notification.createdAt} className="small text-muted">
                      {timeSince(notification.createdAt)}
                    </time>
                    {!notification.isRead && (
                      <Button
                        variant="primary-soft"
                        size="sm"
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className={styles.readButton}
                        disabled={markAsReadMutation.isPending}
                        onClick={(event) => handleMarkAsRead(event, notification)}
                      >
                        <BsCheck2 size={16} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>

      {!standalone && (
        <CardFooter className="text-center py-3">
          <Link href="/notifications" className="btn btn-primary-soft btn-sm">
            See all notifications
          </Link>
        </CardFooter>
      )}
    </Card>
  );

  if (standalone) {
    return <div className={styles.page}>{panel}</div>;
  }

  return (
    <Dropdown as="li" autoClose="outside" className="nav-item ms-2" drop="down" align="end">
      <DropdownToggle
        className="content-none nav-link bg-light icon-md btn btn-light p-0 position-relative"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
      >
        <BsBellFill size={15} aria-hidden="true" />
        {unreadCount > 0 && <span className="badge-notif" aria-hidden="true" />}
      </DropdownToggle>
      <DropdownMenu className={clsx("dropdown-animation p-0 shadow-lg border-0", styles.menu)}>
        {panel}
      </DropdownMenu>
    </Dropdown>
  );
};

export default NotificationDropdown;
