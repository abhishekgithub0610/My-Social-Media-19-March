import type { ProfilePanelLink as FeedProfilePanelLink } from "@/features/profile/types/profile";
import type { ProfilePanelLink } from "@/types/data";

import homeImg from "@/assets/images/icon/home-outline-filled.svg";
import personImg from "@/assets/images/icon/person-outline-filled.svg";
import medalImg from "@/assets/images/icon/medal-outline-filled.svg";
import clockImg from "@/assets/images/icon/clock-outline-filled.svg";
import earthImg from "@/assets/images/icon/earth-outline-filled.svg";
import calendarImg from "@/assets/images/icon/calendar-outline-filled.svg";
import chatImg from "@/assets/images/icon/chat-outline-filled.svg";
import notificationImg from "@/assets/images/icon/notification-outlined-filled.svg";
import cogImg from "@/assets/images/icon/cog-outline-filled.svg";
import likeImg from "@/assets/images/icon/like-outline-filled.svg";
import starImg from "@/assets/images/icon/star-outline-filled.svg";
import taskDoneImg from "@/assets/images/icon/task-done-outline-filled.svg";
import arrowBoxedImg from "@/assets/images/icon/arrow-boxed-outline-filled.svg";
import shieldImg from "@/assets/images/icon/shield-outline-filled.svg";
import handshakeImg from "@/assets/images/icon/handshake-outline-filled.svg";
import chatAltImg from "@/assets/images/icon/chat-alt-outline-filled.svg";
import trashImg from "@/assets/images/icon/trash-var-outline-filled.svg";
import placement from "@/assets/images/placement.png";


export const profilePanelLinksData1: FeedProfilePanelLink[] = [
  {
    icon: "feed",
    name: "Feed",
    link: "/feed",
  },
  {
    icon: "buddies",
    name: "Buddies",
    link: "/buddies",
  },
  {
    icon: "messages",
    name: "Messages",
    link: "/messages",
  },
  {
    icon: "notifications",
    name: "Notifications",
    link: "/notifications",
  },
  {
    icon: "saved",
    name: "Saved Posts",
    link: "/profile/user/saved",
  },
  {
    icon: "thinking",
    name: "Thinking IDE",
    link: "/thinking-ide",
  },
  {
    icon: "slambook",
    name: "Slambook",
    link: "/slambook",
  },
  {
    icon: "pages",
    name: "Pages",
    link: "/pages",
  },
  {
    icon: "settings",
    name: "Settings",
    link: "/settings/account",
  },
];

export const profilePanelLinksData2: ProfilePanelLink[] = [
  {
    image: homeImg,
    name: "Feed",
    link: "/profile/feed",
  },
  {
    image: medalImg,
    name: "Popular",
    link: "",
  },
  {
    image: clockImg,
    name: "Recent",
    link: "",
  },
  {
    image: likeImg,
    name: "Subscriptions",
    link: "",
  },
  {
    image: starImg,
    name: "My favorites",
    link: "",
  },
  {
    image: taskDoneImg,
    name: "Wishlist",
    link: "",
  },
  {
    image: notificationImg,
    name: "Notifications",
    link: "/notifications",
  },
  {
    image: cogImg,
    name: "Settings",
    link: "/settings/account",
  },
  {
    image: arrowBoxedImg,
    name: "Logout",
    link: "/auth/sign-in",
  },
];

export const settingPanelLinksData: ProfilePanelLink[] = [
  {
    image: personImg,
    name: "Account",
    link: "/settings/account",
  },
  {
    image: shieldImg,
    name: "Privacy",
    link: "/settings/privacy",
  },
  {
    image: shieldImg,
    name: "Password and Security",
    link: "/settings/password",
  },
  {
    image: placement,
    name: "Orders and Subscriptions",
    link: "/settings/OrdersAndSubscriptions",
  },
  {
    image: trashImg,
    name: "Close account",
    link: "/settings/close-account",
  },
  {
    image: trashImg,
    name: "Manage interests",
    link: "/settings/interests",
  },
  {
    image: shieldImg,
    name: "Manage blocked users",
    link: "/settings/blocked-users",
  },
];

export const coursePanelLinksData: ProfilePanelLink[] = [
  {
    image: personImg,
    name: "Courses",
    link: "/settings/account",
  },
  {
    image: shieldImg,
    name: "Your Courses",
    link: "/settings/password",
  },
];
