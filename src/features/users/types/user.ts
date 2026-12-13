export type UserProfileType = {
  id: string;
  fullName: string;
  email: string;
  profilePicture?: string;
  isOwner: boolean;
  userNameSlug?: string;
  bio?: string;
  phoneNumber?: string;
  countryCode?: string;
  dateOfBirth?: string;
};

export type UserStatsType = {
  postCount: number | null;
  followerCount: number | null;
  followingCount: number | null;
};
