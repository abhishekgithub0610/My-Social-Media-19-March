"use client";

import Image from "next/image";
import Link from "next/link";
import { useUnreadChatCount } from "@/features/chat/hooks/useChat";
import { useNotificationCounts } from "@/features/notification/hooks/useNotification";
import { BsBell, BsBookmark, BsChatDots, BsX, BsArrowRight, BsCollection, BsGear, BsHouseDoor, BsPeople, BsCheck2, BsCopy, BsJournalBookmark, BsLightbulb, BsZoomIn } from "react-icons/bs";
import { usePathname } from "next/navigation";
import { Card, CardBody, CardFooter } from "react-bootstrap";
import {
  currentYear,
  developedBy,
  developedByLink,
} from "@/shared/constants/appConstants";
import type { ProfilePanelLink } from "@/features/profile/types/profile";
import avatar7 from "@/assets/images/avatar/07.jpg";
import { useSavedProfileCover } from "@/features/profile/hooks/useProfileCover";
import { profileCoverSrc } from "./profileCoverStyle";
import { useAuthStore } from "@/features/account/store/authStore";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Modal } from "react-bootstrap";
import { usePanelProfile } from "@/features/profile/hooks/usePanelProfile";
import { useBuddies } from "@/features/buddies/hooks/useBuddies";
import BuddyRow from "@/features/buddies/components/BuddyRow";
import styles from "./ProfilePanel.module.css";
import { useUserStats } from "@/features/users/hooks/useUserStats";
import { useImageViewer } from "@/shared/components/ui/image-viewer/useImageViewer";
type ProfilePanelProps = {
  links: ProfilePanelLink[];
  onNavigate?: () => void;
};

const icons = {
  messages: BsChatDots,
  notifications: BsBell,
  saved: BsBookmark,
  feed: BsHouseDoor,
  buddies: BsPeople,
  thinking: BsLightbulb,
  slambook: BsJournalBookmark,
  pages: BsCollection,
  settings: BsGear,
};

function PanelIcon({ item }: { item: ProfilePanelLink }) {
  if (item.icon) {
    const Icon = icons[item.icon];
    return <Icon size={20} aria-hidden="true" />;
  }
  return item.image ? <Image src={item.image} alt="" height={20} width={20} /> : null;
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function ProfileNav({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const measure = () => setFits(nav.offsetHeight + 96 <= window.innerHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <nav ref={ref} aria-label="Profile navigation" className={`navbar navbar-expand-lg mx-0 p-0 ${fits ? styles.sticky : ""}`}>
      {children}
    </nav>
  );
}

function Username({ name }: { name: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 2500);
    return () => clearTimeout(timer);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText("@" + name);
      setStatus("Copied");
    } catch {
      setStatus("Select the username to copy it manually.");
    }
  }
  return (
    <div className="small text-body-secondary">
      <span className="user-select-all">@{name}</span>
      <button type="button" className={styles.copy} onClick={copy} title="Copy username" aria-label="Copy username">
        {status === "Copied" ? <BsCheck2 /> : <BsCopy />}
      </button>
      <div role="status" className="small">{status}</div>
    </div>
  );
}

function ActivityBadge({ count, label }: { count: number; label: string }) {
  if (!(count > 0)) return null;
  return (
    <span className={styles.badge}>
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="visually-hidden">{count} {label}</span>
    </span>
  );
}

function subscribeToDismissal(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("profile-completion-dismissed", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("profile-completion-dismissed", listener);
  };
}

function Completion({ id, percent, next, onNavigate }: {
  id: string; percent: number; next: string; onNavigate?: () => void;
}) {
  const key = "profile-completion-dismissed:" + id;
  const [dismissed, setDismissed] = useState(false);
  const visible = useSyncExternalStore(subscribeToDismissal, () => {
    try { return !localStorage.getItem(key); }
    catch { return true; }
  }, () => false);
  if (!visible || dismissed) return null;
  return (
    <div className={styles.completion}>
      <button type="button" aria-label="Dismiss profile completion" onClick={() => {
        setDismissed(true);
        try { localStorage.setItem(key, "1"); } catch { /* Storage is optional. */ }
        window.dispatchEvent(new Event("profile-completion-dismissed"));
      }}><BsX size={20} /></button>
      <strong>Profile {percent}% complete</strong>
      <progress aria-label="Profile completion" max={100} value={percent} />
      <Link href="/settings/account" onNavigate={onNavigate}>Add your {next}</Link>
    </div>
  );
}

const ProfilePanel = ({ links, onNavigate }: ProfilePanelProps) => {
  const pathname = usePathname();
  const activeLink = links.find(({ link }) => link && (pathname === link || pathname.startsWith(link + "/")));
  const { user } = useAuthStore();
  const { completion, profile, subtitle, picture, username, isPending } = usePanelProfile(user?.id);
  const { data: cover, isPending: loadingCover } = useSavedProfileCover(user?.id);
  const messages = useUnreadChatCount();
  const notifications = useNotificationCounts();
  const [failedPicture, setFailedPicture] = useState<string>();
  const [failedCover, setFailedCover] = useState<string>();
  const avatar = picture && failedPicture !== picture ? picture : avatar7.src;
  const originalCover = profileCoverSrc(cover);
  const fallbackCover = originalCover === failedCover;
  const coverSrc = fallbackCover ? profileCoverSrc() : originalCover;
  const [list, setList] = useState<"Followers" | "Following" | null>(null);
  const {
    data: userStats,
    isPending: isStatsPending,
    isError: isStatsError,
    refetch: retryStats,
    isFetching: fetchingStats,
  } = useUserStats(user?.id);
  const displayStat = (count: number | null | undefined) =>
    isStatsPending ? <span className={styles.placeholder} /> :
      count == null ? "—" : compact.format(count);
  const { openImage } = useImageViewer();
  const stats = [
    ["Posts", userStats?.postCount],
    ["Followers", userStats?.followerCount],
    ["Following", userStats?.followingCount],
  ] as const;

  return (
    <>
      <Card className={`overflow-hidden h-100 ${styles.panel}`} style={{ borderRadius: 14, boxShadow: "0 4px 18px #1528460a" }}>
        <button type="button" className={styles.cover} aria-label="View cover photo"
          disabled={loadingCover} title="View cover photo"
          onClick={() => openImage({ id: "profile-cover", src: coverSrc, alt: "Profile cover" })}>
          {!loadingCover && <Image src={coverSrc} onError={() => setFailedCover(originalCover)} alt="" fill unoptimized
            style={{ objectFit: "cover", objectPosition: cover && !fallbackCover ? `${cover.x}% ${cover.y}%` : "center" }}
            onLoad={event => { event.currentTarget.dataset.loaded = "true"; }} />}
        </button>
        <CardBody className="pt-0">
          <div className="text-center text-break">
            <button type="button" disabled={isPending} className={styles.avatar}
              aria-label="View profile photo" title="View profile photo"
              onClick={() => openImage({ id: "profile-avatar", src: avatar, alt: "Profile avatar" })}>
              {!isPending && <Image src={avatar} onError={() => setFailedPicture(avatar)} alt="" width={90} height={90} unoptimized className="w-100 h-100 object-fit-cover" />}
              {!isPending && <span className={styles.zoom}><BsZoomIn aria-hidden="true" /></span>}
            </button>
            {isPending ? (
              <div role="status" className={styles.loading}>
                <span className="visually-hidden">Loading profile…</span>
                <span className={styles.placeholder} />
                <span className={styles.placeholder} />
              </div>
            ) : (
              <>
                <h5 className="mb-0 fw-bold" style={{ fontSize: 18 }}>
                  <Link href="/profile/user" onNavigate={onNavigate}>{profile?.fullName || user?.name || "My profile"}</Link>
                </h5>
                {username && <Username key={username} name={username} />}
                {subtitle && <div className="text-body-secondary" style={{ fontSize: 14 }}>{subtitle}</div>}
                {profile?.bio && <PanelBio key={profile.bio} text={profile.bio} />}
              </>
            )}
            <div className={styles.stats} aria-busy={isStatsPending}>
              {stats.map(([label, count]) => {
                const exact = count?.toLocaleString("en-US");
                const action = label === "Following" ? "View people you follow" : `View ${label.toLowerCase()}`;
                const attributes = {
                  title: exact ? `${action} (${exact})` : action,
                  "aria-label": exact ? `${exact} ${label}` : action,
                };
                const content = <><strong>{displayStat(count)}</strong>{label}</>;
                return label === "Posts"
                  ? <Link key={label} {...attributes} href="/profile/user" onNavigate={onNavigate}>{content}</Link>
                  : <button key={label} {...attributes} type="button" aria-haspopup="dialog" onClick={() => setList(label)}>{content}</button>;
              })}
            </div>
          </div>
          {isStatsError && (
            <div role="status" className="small text-center">
              {userStats ? "Stats may be outdated." : "Stats unavailable."}{" "}
              <button className="btn btn-link btn-sm" disabled={fetchingStats} onClick={() => void retryStats()}>Retry</button>
            </div>
          )}
          {completion && user?.id && <Completion key={user.id} id={user.id} percent={completion.percent}
            next={String(completion.next)} onNavigate={onNavigate} />}
          {list && <ConnectionList list={list} close={() => setList(null)} />}
          <hr className={styles.divider} />

          <ul className={`nav flex-column fw-bold ${styles.navigation}`}>
            {links.map((item, idx) => (
              <li key={item.name + idx} className="nav-item">
                <Link
                  className="nav-link"
                  aria-current={activeLink === item ? (pathname === item.link ? "page" : "location") : undefined}
                  href={item.link}
                  onNavigate={onNavigate}
                >
                  <PanelIcon item={item} />
                  <span>{item.name}</span>
                  {item.icon === "messages" && <ActivityBadge count={messages} label="unread conversations" />}
                  {item.icon === "notifications" && <ActivityBadge count={notifications.count} label="unread notifications" />}
                  {item.icon === "buddies" && <ActivityBadge count={notifications.unreadFriendRequests ?? 0} label="unread friend requests" />}
                </Link>
              </li>
            ))}
          </ul>
        </CardBody>

        <CardFooter className="p-0">
          <Link href="/profile/user" className={styles.viewProfile} onNavigate={onNavigate}>
            View profile <BsArrowRight aria-hidden="true" />
          </Link>
        </CardFooter>
      </Card>
      <ul className="nav small mt-4 justify-content-center lh-1">
        {/* <li className="nav-item">
          <Link className="nav-link" href="/profile/about">
            About
          </Link>
        </li> */}
        {/* <li className="nav-item">
          <Link className="nav-link" href="/settings/account">
            Settings
          </Link>
        </li> */}
        <li className="nav-item">
          <Link
            className="nav-link"
            target="_blank"
            rel="noreferrer"
            href={developedByLink}
          >
            Support{" "}
          </Link>
        </li>
        {/* <li className="nav-item">
          <Link className="nav-link" target="_blank" rel="noreferrer" href="#">
            Docs{" "}
          </Link>
        </li> */}
        <li className="nav-item">
          <Link className="nav-link" href="/help" onNavigate={onNavigate}>
            Help
          </Link>
        </li>
        {/* <li className="nav-item">
          <Link className="nav-link" href="/privacy-terms">
            Privacy &amp; terms
          </Link>
        </li> */}
      </ul>

      <p className="small text-center mt-1">
        ©{currentYear}{" "}
        <a
          className="text-reset"
          target="_blank"
          rel="noreferrer"
          href={developedByLink}
        >
          {" "}
          {developedBy}{" "}
        </a>
      </p>
    </>
  );
};

function ConnectionList({ list, close }: { list: "Followers" | "Following"; close: () => void }) {
  const { data, isPending, isError, refetch } = useBuddies(list === "Followers" ? "followers" : "following");
  return (
    <Modal show centered scrollable onHide={close} aria-labelledby="connections-title">
      <Modal.Header closeButton><Modal.Title id="connections-title">{list}</Modal.Title></Modal.Header>
      <Modal.Body>
        {isPending ? <div role="status">Loading...</div>
          : isError ? <button type="button" className="btn btn-link" onClick={() => refetch()}>Could not load list. Try again</button>
          : data.length ? data.map(buddy => <BuddyRow key={buddy.id} buddy={buddy} />)
          : list === "Followers" ? "No followers yet." : "You aren’t following anyone yet."}
      </Modal.Body>
    </Modal>
  );
}

function PanelBio({ text }: { text: string }) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setHeight(node.scrollHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Three lines at the bio’s 22px line height.
  const limit = 66;
  return (
    <div className={styles.bio}>
      <div id={id} style={{ maxHeight: expanded ? height : limit }}>
        <p ref={ref} className="mb-0">{text}</p>
      </div>
      {height > limit && (
        <button type="button" className="btn btn-link btn-sm p-0" aria-controls={id}
          aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
          {expanded ? "See less" : "See more"}
        </button>
      )}
    </div>
  );
}

export default ProfilePanel;
