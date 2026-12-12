import { baseClient } from "@/shared/api/baseClient";
import type { SearchScope } from "./searchApi";

export interface SearchPerformanceReport {
  windowStart: string;
  generatedAt: string;
  collectionStartedAt: string;
  slowBlogThresholdMs: number;
  tabs: {
    scope: SearchScope;
    requests: number;
    successfulRequests: number;
    zeroResults: number;
    zeroResultRate: number | null;
    p50Ms: number | null;
    p95Ms: number | null;
  }[];
  slowBlogs: {
    samples: number;
    averageRequestMs: number | null;
    averageBlogSqlMs: number | null;
    blogSqlShare: number | null;
    sqlMajoritySamples: number;
  };
}

export const searchHistoryPeriods = { 24: "24 hours", 168: "7 days", 720: "30 days" } as const;
export type SearchHistoryPeriod = keyof typeof searchHistoryPeriods;

export async function getSearchPerformance(hours: SearchHistoryPeriod, signal: AbortSignal) {
  const { data } = await baseClient.get<SearchPerformanceReport>("/search/performance", { params: { hours }, signal });
  return data;
}
