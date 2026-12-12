import { CommentType } from "@/types/data";

export interface Post {
  id: string;
  content: string;
  authorId: string;
}
export interface FeedPageDto {
  name: string;
  avatar: string;
  id: string;
  isFollowing?: boolean;
  pageType?: number | string | null;
  followType?: number | string | null;
}
export interface FeedUserDto {
  name: string;
  avatar: string;
  id: string;
}

export interface MediaDto {
  url: string;
  type: string;
}

export interface PostFeedDto {
  id: string;
  content: string;
  media?: MediaDto[];
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  user: FeedUserDto;
  pageDetails: FeedPageDto;
  isLikedByCurrentUser?: boolean;
  isLiked?: boolean;
  isSaved?: boolean;
  comments?: CommentType[];
}

export interface PagedResult<T> {
  items: T[];
  hasMore: boolean;
}

export interface SavedPostsPage extends PagedResult<PostFeedDto> {
  nextCursor: string | null;
}

export interface PostDetailComment {
  id: string;
  comment: string;
  socialUser: Pick<FeedUserDto, "name">;
  children: PostDetailComment[];
}

export interface PostDetailResult {
  post: {
    id: string;
    content: string | null;
    author: string;
    createdAt: string;
    media: MediaDto[];
  };
  comments: PostDetailComment[];
}
