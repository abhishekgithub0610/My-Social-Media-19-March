import SearchResults from "@/features/search/SearchResults";
import { searchRangeFromParam, searchSortFromParam, searchTabFromParam } from "@/features/search/searchApi";

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; tab?: string | string[]; page?: string | string[]; sort?: string | string[]; range?: string | string[] }>;
}) {
  const { q, tab, page, sort, range } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const activeTab = searchTabFromParam(tab);
  const parsedPage = typeof page === "string" ? Number(page) : 1;
  const activePage = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 1000 ? parsedPage : 1;
  return <SearchResults query={query} tab={activeTab} page={activePage} sort={searchSortFromParam(activeTab, sort)} range={searchRangeFromParam(activeTab, range)} />;
}
