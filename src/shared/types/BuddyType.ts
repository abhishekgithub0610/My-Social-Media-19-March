export type BuddyType = {
  id: string;
  buddyName: string;
  displayName: string;
  aboutBuddy: string;
  buddyImageUrl?: string | null;
  isFollowing: boolean;
  isOwner: boolean;
};
