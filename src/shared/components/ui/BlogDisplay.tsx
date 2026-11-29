import Link from "next/link";
import { BsCalendarDate } from "react-icons/bs";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export function BlogDate({ value, showIcon = true }: { value: string; showIcon?: boolean }) {
  return (
    <time dateTime={value}>
      {showIcon && <BsCalendarDate aria-hidden="true" className="me-1" />}
      {dateFormat.format(new Date(value))}
    </time>
  );
}

export function BlogLoadError({ retry }: { retry: () => void }) {
  return (
    <div className="alert alert-danger" role="alert">
      Could not load blogs.{" "}
      <button type="button" className="btn btn-link p-0 align-baseline" onClick={retry}>Try again</button>
    </div>
  );
}

export function BlogSignIn() {
  return <p><Link href="/sign-in">Sign in</Link> to read blogs.</p>;
}
