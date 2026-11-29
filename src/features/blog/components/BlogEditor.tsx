"use client";

import { isAxiosError } from "axios";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Modal } from "react-bootstrap";
import { useBlogCoverUrl, useBlogs, useSaveBlog } from "../hooks/useBlogs";
import { useBlogRecovery } from "../hooks/useBlogRecovery";
import type { Blog, BlogDraft } from "../services/blogApi";
import BlogContent from "./BlogContent";
import BlogCover from "./BlogCover";
import { inspectBlogHtml } from "./BlogHtml";

const acceptedImageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxCoverBytes = 5 * 1024 * 1024;
const categoryOptions: readonly string[] = [
  "Art & Design",
  "Automotive",
  "Books & Literature",
  "Business",
  "Career",
  "Culture",
  "Education",
  "Entertainment",
  "Environment",
  "Family & Parenting",
  "Fashion",
  "Finance",
  "Food",
  "Gaming",
  "Health & Fitness",
  "History",
  "Home & Garden",
  "Lifestyle",
  "Mental Health",
  "Music",
  "News",
  "Personal Development",
  "Pets & Animals",
  "Photography",
  "Productivity",
  "Relationships",
  "Science",
  "Social Media",
  "Spirituality",
  "Sports",
  "Sustainability",
  "Technology",
  "Travel",
  "Wellness",
  "Work & Leadership",
  "Writing",
];

type Props = {
  blog?: Blog;
  onSaved: (blog: Blog) => void;
  onCancel?: () => void;
};

function localDateTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return Number.isFinite(local.getTime()) ? local.toISOString().slice(0, 16) : "";
}

function canonicalName(value: string, options: readonly string[]) {
  const trimmed = value.trim();
  return options.find((option) => option.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
}

function readDraft(
  form: HTMLFormElement,
  removeCover: boolean,
  knownTags: readonly string[],
): BlogDraft {
  const fields = new FormData(form);
  const photo = fields.get("coverPhoto");
  const tags = new Map<string, string>();
  for (const value of String(fields.get("tags") ?? "").split(",")) {
    const tag = canonicalName(value, knownTags);
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  }

  return {
    categories: fields.getAll("categories").map(String),
    tags: [...tags.values()],
    coverPhoto: photo instanceof File && photo.size > 0 ? photo : undefined,
    removeCover,
    title: String(fields.get("title") ?? "").trim(),
    summary: String(fields.get("summary") ?? "").trim(),
    body: String(fields.get("body") ?? "").trim(),
    isHtml: fields.get("format") === "html",
  };
}

export default function BlogEditor({ blog, onSaved, onCancel }: Props) {
  const save = useSaveBlog(blog?.id);
  const catalog = useBlogs(0, 4);
  const knownTags = catalog.data?.tags ?? [];
  const [summary, setSummary] = useState(blog?.summary ?? "");
  const previousCategories = blog?.categories ?? (blog?.category ? [blog.category] : []);
  const [selectedCategories, setSelectedCategories] = useState(() =>
    previousCategories.map((value) => canonicalName(value, categoryOptions))
      .filter((value) => categoryOptions.includes(value)),
  );
  const legacyCategories = previousCategories.filter((value) =>
    !categoryOptions.includes(canonicalName(value, categoryOptions)),
  );
  const [tagInput, setTagInput] = useState(blog?.tags?.join(", ") ?? "");
  const tagParts = tagInput.split(",");
  const activeTag = tagParts.pop() ?? "";
  const tagSearch = activeTag.trim().toLowerCase();
  const selectedTags = new Set(tagParts.map((tag) => tag.trim().toLowerCase()));
  const tagPrefix = tagInput.slice(0, tagInput.length - activeTag.length) + (activeTag.match(/^\s*/)?.[0] ?? "");
  const tagSuggestions = knownTags
    .filter((tag) => tag.toLowerCase().startsWith(tagSearch) && !selectedTags.has(tag.toLowerCase()))
    .slice(0, 10);
  const form = useRef<HTMLFormElement>(null);
  const recovery = useBlogRecovery(blog?.id, blog?.updatedAt ?? blog?.publishedAt);
  const [recoveryStatus, setRecoveryStatus] = useState<"idle" | "saved" | "failed">("idle");
  const [restoreCoverNotice, setRestoreCoverNotice] = useState(false);
  const [restoringCover, setRestoringCover] = useState(false);
  const [coverAutosaveError, setCoverAutosaveError] = useState(false);
  const [body, setBody] = useState(blog?.body ?? "");
  const [format, setFormat] = useState(blog?.isHtml ? "html" : "text");
  const accessibility = useMemo(() => format === "html" ? inspectBlogHtml(body) : null, [format, body]);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [removeCover, setRemoveCover] = useState(false);
  const [coverError, setCoverError] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const [preview, setPreview] = useState<BlogDraft | null>(null);
  const currentCover = blog?.coverImageName;
  const savedCoverUrl = useBlogCoverUrl(blog);
  const displayedCover = previewUrl ?? (removeCover ? undefined : savedCoverUrl);
  const canSaveDraft = !blog || blog.isDraft || blog.isScheduled;
  const canSchedule = canSaveDraft && Boolean(catalog.data?.supportsScheduling);
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    localDateTime(blog?.isScheduled ? blog.publishedAt : undefined),
  );
  const checklist = [
    { label: "Summary", complete: Boolean(summary.trim()), required: true },
    { label: "Categories", complete: selectedCategories.length > 0, required: false },
    { label: "Tags", complete: tagInput.split(",").some((tag) => Boolean(tag.trim())), required: false },
    { label: "Cover photo", complete: !coverError && Boolean(previewUrl || (currentCover && !removeCover)), required: false },
  ];

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function selectCover(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const invalid = file && (!acceptedImageTypes.includes(file.type) || file.size === 0 || file.size > maxCoverBytes);
    const error = invalid ? "Choose a JPG, PNG, or WebP image up to 5 MB." : undefined;
    input.setCustomValidity(error ?? "");
    setCoverError(error);
    setPreviewUrl(file && !invalid ? URL.createObjectURL(file) : undefined);
    if (file && !invalid) setRemoveCover(false);
    setRestoreCoverNotice(false);
    void recovery.saveCover(file && !invalid ? file : undefined)
      .then((saved) => setCoverAutosaveError(Boolean(file && !invalid && !saved)));
  }

  async function restoreDraft() {
    const draft = recovery.draft;
    const editor = form.current;
    if (!draft || !editor) return;

    const titleField = editor.elements.namedItem("title");
    if (titleField instanceof HTMLInputElement) titleField.value = draft.title;
    setBody(draft.body);
    setScheduledLocal(draft.scheduledLocal ?? "");
    setFormat(draft.isHtml ? "html" : "text");

    setSummary(draft.summary);
    setTagInput(draft.tags);
    setSelectedCategories(draft.categories.filter((category) => categoryOptions.includes(category)));
    setRemoveCover(draft.removeCover);
    setRecoveryStatus("saved");
    if (draft.hadUpload) {
      setRestoringCover(true);
      const file = await recovery.loadCover();
      setRestoringCover(false);
      const input = editor.elements.namedItem("coverPhoto");
      if (input instanceof HTMLInputElement && input.isConnected && !input.files?.length) {
        if (file) {
          const transfer = new DataTransfer();
          transfer.items.add(file);
          input.files = transfer.files;
          setPreviewUrl(URL.createObjectURL(file));
          setRemoveCover(false);
        } else {
          setRestoreCoverNotice(true);
        }
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || save.isSuccess || restoringCover) return;

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const isDraft = Boolean(canSaveDraft && submitter?.getAttribute("value") === "draft");
    const draft = readDraft(event.currentTarget, removeCover, knownTags);
    const scheduled = canSchedule && !isDraft && scheduledLocal ? new Date(scheduledLocal) : undefined;
    const error = !draft.title ? "Enter a title."
      : !isDraft && scheduledLocal && !canSchedule ? "Scheduling is currently unavailable."
      : scheduled && !Number.isFinite(scheduled.getTime())
        ? "Choose a future publication time."
      : !isDraft && (!draft.summary || !draft.body) ? "Enter a summary and article before publishing."
      : (draft.tags?.length ?? 0) > 8 || draft.tags?.some((tag) => tag.length > 40) ? "Use up to 8 tags of 40 characters each."
      : undefined;

    setFieldError(error);
    if (error) return;
    save.mutate({ ...draft, isDraft, scheduledAt: scheduled?.toISOString() }, {
      onSuccess: (savedBlog) => {
        recovery.clear();
        onSaved(savedBlog);
      },
    });
  }

  const response = isAxiosError<{ message?: string }>(save.error) ? save.error.response : undefined;
  const status = response?.status;
  const error = fieldError ?? (save.isError
    ? status === 403 ? "Only admins can save blogs."
      : status === 404 ? "This blog could not be found."
      : status === 409 ? "The blog changed while you were editing. Reopen it before saving again."
      : status === 400 ? response?.data?.message ?? "Check the title, summary, article, tags, and cover photo."
      : "Could not save the blog. Try again."
    : undefined);

  return (
    <>
      {recoveryStatus === "idle" && recovery.draft && (
        <div className="alert alert-info d-flex flex-wrap align-items-center gap-2">
          <span>Unsaved edits available from {new Date(recovery.draft.savedAt).toLocaleString()}.</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => void restoreDraft()}>Restore edits</button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => recovery.clear()}>Discard local copy</button>
        </div>
      )}
      <form ref={form} onSubmit={handleSubmit}
        onChange={(event) => setRecoveryStatus(recovery.save(event.currentTarget) ? "saved" : "failed")}>
        <fieldset disabled={save.isPending || save.isSuccess || restoringCover}>
          <div className="mb-3">
            <label htmlFor="blog-title" className="form-label">Title</label>
            <input id="blog-title" name="title" className="form-control" required maxLength={160} defaultValue={blog?.title} />
          </div>
          <div className="mb-3">
            <label htmlFor="blog-summary" className="form-label">Summary</label>
            <textarea id="blog-summary" name="summary" className="form-control" rows={2} maxLength={400} value={summary} onChange={(event) => setSummary(event.target.value)} />
          </div>
          <div className="mb-3">
            <div id="blog-category-label" className="form-label">Categories</div>
            <details className="border rounded">
              <summary className="px-3 py-2">
                {selectedCategories.length === 0 ? "Select categories" : `${selectedCategories.length} selected`}
              </summary>
              <div className="px-3 pb-2 overflow-auto" style={{ maxHeight: "16rem" }}
                role="group" aria-labelledby="blog-category-label">
                {categoryOptions.map((option, index) => (
                  <div className="form-check" key={option}>
                    <input id={`blog-category-${index}`} type="checkbox" name="categories"
                      value={option} className="form-check-input" checked={selectedCategories.includes(option)}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setSelectedCategories((current) => checked
                          ? [...current, option]
                          : current.filter((item) => item !== option));
                      }} />
                    <label htmlFor={`blog-category-${index}`} className="form-check-label">{option}</label>
                  </div>
                ))}
              </div>
            </details>
            {selectedCategories.length > 0 && (
              <div className="form-text">{selectedCategories.join(", ")}</div>
            )}
            {legacyCategories.length > 0 && (
              <div className="form-text">Replace the old categories ({legacyCategories.join(", ")}) with choices from the list.</div>
            )}
          </div>
          <div className="mb-3">
            <label htmlFor="blog-tags" className="form-label">Tags</label>
            <input id="blog-tags" name="tags" className="form-control" maxLength={334}
              list="blog-tag-options" aria-describedby="blog-tags-help" value={tagInput}
              onChange={(event) => setTagInput(event.target.value)} />
            <datalist id="blog-tag-options">
              {tagSuggestions.map((tag) => <option key={tag} value={tagPrefix + tag} />)}
            </datalist>
            <div id="blog-tags-help" className="form-text">Choose existing tags or type new ones. Separate up to 8 tags with commas.</div>
          </div>
          <div className="mb-3">
            <label htmlFor="blog-cover" className="form-label">Cover photo</label>
            <input type="file" id="blog-cover" name="coverPhoto" className="form-control"
              accept={acceptedImageTypes.join(",")} aria-describedby="blog-cover-help"
              aria-invalid={Boolean(coverError)} onChange={selectCover} />
            <div id="blog-cover-help" className="form-text">JPG, PNG, or WebP up to 5 MB.</div>
            {coverError && <p className="small text-danger mb-0" role="alert">{coverError}</p>}
            {displayedCover && <div className="mt-3"><BlogCover src={displayedCover} wide /></div>}
            {currentCover && !previewUrl && (
              <div className="form-check mt-2">
                <input id="blog-remove-cover" name="removeCover" className="form-check-input" type="checkbox" checked={removeCover}
                  onChange={(event) => setRemoveCover(event.target.checked)} />
                <label htmlFor="blog-remove-cover" className="form-check-label">Remove current photo</label>
              </div>
            )}
          </div>
          <div className="mb-3">
            <label htmlFor="blog-format" className="form-label">Article format</label>
            <select id="blog-format" name="format" className="form-select" value={format} onChange={(event) => setFormat(event.target.value)}
              aria-describedby="blog-format-help">
              <option value="text">Plain text</option>
              <option value="html">HTML</option>
            </select>
            <div id="blog-format-help" className="form-text">Choose HTML to paste markup for headings, lists, links, and images.</div>
          </div>
          <div className="mb-3">
            <label htmlFor="blog-body" className="form-label">Article</label>
            <textarea id="blog-body" name="body" className="form-control" rows={10} maxLength={30000} value={body} onChange={(event) => setBody(event.target.value)} />
          </div>
          {canSchedule && (
            <div className="mb-3">
              <label htmlFor="blog-schedule" className="form-label">Schedule publication</label>
              <input id="blog-schedule" name="scheduledLocal" type="datetime-local" className="form-control"
                value={scheduledLocal} aria-describedby="blog-schedule-help"
                onChange={(event) => setScheduledLocal(event.target.value)} />
              <div id="blog-schedule-help" className="form-text">Uses this device’s time zone. Leave blank to publish immediately.</div>
            </div>
          )}
          <div className="border rounded p-3 mb-3" role="group" aria-labelledby="blog-checklist-heading">
            <h2 id="blog-checklist-heading" className="h6 mb-2">Publishing checklist</h2>
            <ul className="list-unstyled small mb-0">
              {checklist.map(({ label, complete, required }) => (
                <li key={label} className="d-flex justify-content-between gap-2 mb-1">
                  <span>{label}{required ? " (required to publish)" : " (optional)"}</span>
                  <span className={complete ? "text-success" : "text-secondary"}>{complete ? "Added" : "Missing"}</span>
                </li>
              ))}
            </ul>
            {accessibility && (
              <div className="small mt-2" aria-live="polite">
                <h3 className="h6 mb-1">HTML accessibility</h3>
                {accessibility.missingAlt === 0 && accessibility.headingIssues === 0
                  ? <p className="text-success mb-0">Image descriptions and heading order checks passed.</p>
                  : (
                    <ul className="mb-0 ps-3">
                      {accessibility.missingAlt > 0 && <li>{accessibility.missingAlt} image(s) missing alt text. Add a description, or use <code>{'alt=""'}</code> for decorative images.</li>}
                      {accessibility.headingIssues > 0 && <li>{accessibility.headingIssues} heading level issue(s). Start with h2 and avoid skipping levels when nesting sections.</li>}
                    </ul>
                  )}
              </div>
            )}
          </div>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          {coverAutosaveError && <p className="small text-danger" role="status">The cover could not be autosaved on this device.</p>}
          {restoreCoverNotice && !previewUrl && (
            <p className="small text-secondary">Select your cover photo again to attach it.</p>
          )}
          {recoveryStatus === "saved" && recovery.draft && (
            <p className="small text-secondary">Last autosaved on this device at {new Date(recovery.draft.savedAt).toLocaleTimeString()}.</p>
          )}
          {recoveryStatus === "failed" && (
            <p role="status" className="small text-danger">Autosave is unavailable on this device. Save your changes to keep them.</p>
          )}
          <div className="d-flex flex-wrap gap-2">
            <button className="btn btn-primary" type="submit" value="publish">
              {save.isPending ? "Saving..." : canSaveDraft ? (canSchedule && scheduledLocal ? "Schedule blog" : "Publish blog") : "Save changes"}
            </button>
            {canSaveDraft && <button className="btn btn-outline-primary" type="submit" value="draft">{blog?.isScheduled ? "Unschedule and save draft" : "Save draft"}</button>}
            <button className="btn btn-outline-secondary" type="button"
              onClick={() => { if (form.current) setPreview(readDraft(form.current, removeCover, knownTags)); }}>Preview</button>
            {onCancel && <button className="btn btn-outline-secondary" type="button" onClick={onCancel}>Cancel</button>}
          </div>
        </fieldset>
      </form>
      <Modal size="lg" show={preview !== null} onHide={() => setPreview(null)} aria-labelledby="blog-preview-title">
        <Modal.Header closeButton><Modal.Title id="blog-preview-title">Blog preview</Modal.Title></Modal.Header>
        <Modal.Body>{preview && <BlogContent {...preview} coverUrl={displayedCover} preview />}</Modal.Body>
        <Modal.Footer><button type="button" className="btn btn-secondary" onClick={() => setPreview(null)}>Back to editor</button></Modal.Footer>
      </Modal>
    </>
  );
}
