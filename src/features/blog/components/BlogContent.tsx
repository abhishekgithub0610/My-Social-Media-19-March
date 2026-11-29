import Link from "next/link";
import { BlogDate } from "@/shared/components/ui/BlogDisplay";
import BlogCover from "./BlogCover";
import BlogHtml from "./BlogHtml";

type Props = {
  title: string;
  summary: string;
  body: string;
  category?: string | null;
  categories?: string[];
  tags?: string[];
  isHtml: boolean;
  coverUrl?: string;
  publishedAt?: string;
  isDraft?: boolean;
  isScheduled?: boolean;
  preview?: boolean;
};

export default function BlogContent({
  title, summary, body, category, categories, tags, isHtml, coverUrl, publishedAt, isDraft, isScheduled, preview,
}: Props) {
  const Heading = preview ? "h2" : "h1";
  const labels = categories ?? (category ? [category] : []);

  return (
    <>
      {coverUrl && <div className="mb-4"><BlogCover src={coverUrl} wide /></div>}
      {(labels.length > 0 || isDraft || isScheduled) && (
        <div className="d-flex flex-wrap gap-2 mb-2">
          {labels.map((label) => <span key={label} className="badge bg-primary bg-opacity-10 text-primary">{label}</span>)}
          {isDraft && <span className="badge bg-warning bg-opacity-10 text-warning">Draft</span>}
          {isScheduled && <span className="badge bg-info bg-opacity-10 text-info">Scheduled</span>}
        </div>
      )}
      <Heading className="h2 mb-2 text-break">{title || "Untitled blog"}</Heading>
      {!isDraft && publishedAt && (
        <div className="small text-secondary">
          {isScheduled ? <>Publishes <time dateTime={publishedAt}>{new Date(publishedAt).toLocaleString()}</time></>
            : <BlogDate value={publishedAt} />}
        </div>
      )}
      {summary && <p className="lead mt-4 mb-3 text-break">{summary}</p>}
      {isHtml ? <BlogHtml source={body} showContents={!preview} /> : <div style={{ whiteSpace: "pre-wrap" }}>{body}</div>}
      {Boolean(tags?.length) && (
        <ul aria-label="Blog tags" className="list-unstyled d-flex flex-wrap gap-2 mt-4 mb-0">
          {tags?.map((tag) => (
            <li key={tag}>
              {preview || isDraft || isScheduled
                ? <span className="badge bg-light text-body">{tag}</span>
                : <Link href={{ pathname: "/blogs", query: { tag } }} className="badge bg-light text-body">{tag}</Link>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
