import { useRef, useState } from "react";
import { Button, Form, ProgressBar, Stack } from "react-bootstrap";
import { BsArrowLeft, BsArrowRight, BsLock } from "react-icons/bs";
import type { Answers, Invitation, RecipientOption } from "../types";
import { hasAnswer, validateAnswers } from "../validation";
import { AnswerPages, QuestionFields } from "./QuestionFields";
import { BookCover } from "./BookPreview";
import styles from "./slambook.module.css";

export function SendForm({ contacts, preselected, unavailable, busy, send }: {
  contacts: RecipientOption[];
  preselected?: string;
  unavailable: Set<string>;
  busy: boolean;
  send: (ids: string[], message: string, key: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<string[]>(preselected &&
    contacts.some(({ id, eligible }) => id === preselected && eligible) && !unavailable.has(preselected) ? [preselected] : []);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const term = search.trim().toLowerCase().replace(/^@/, "");
  const matches = contacts.filter(({ name, username }) => name.toLowerCase().includes(term) || username?.toLowerCase().includes(term));
  const recipientIds = contacts.filter(({ id, eligible }) => eligible && selected.includes(id) && !unavailable.has(id)).map(({ id }) => id).sort();
  function submit() {
    const note = message.trim();
    const payload = JSON.stringify([recipientIds, note]);
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() };
    send(recipientIds, note, attempt.current.key);
  }
  return <Stack gap={3}>
    <Form.Control type="search" aria-label="Search people you follow" placeholder="Search by name or username"
      value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} />
    <fieldset>
      <legend className="fs-6">People you follow</legend>
      {matches.some(({ eligible }) => !eligible) && <p className="small text-body-secondary">
        To send a Slambook, you must follow each other and the recipient must be able to receive invitations.
      </p>}
      {!matches.length && <p className="text-body-secondary" role="status">{contacts.length
        ? "No people you follow match your search."
        : "You haven’t followed anyone yet."}</p>}
      {matches.map(({ id, name, eligible }) => <Form.Check key={id} id={`recipient-${id}`} checked={recipientIds.includes(id)}
        disabled={busy || !eligible || unavailable.has(id) || (!selected.includes(id) && recipientIds.length >= 10)}
        label={unavailable.has(id) ? `${name} (already invited)` : eligible ? name : `${name} (unavailable for invitations)`}
        onChange={(e) => setSelected(e.target.checked ? [...selected, id] : selected.filter((entry) => entry !== id))} />)}
    </fieldset>
    <Form.Group controlId="invitation-message"><Form.Label>Personal message (optional)</Form.Label>
      <Form.Control as="textarea" maxLength={500} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
    </Form.Group>
    {recipientIds.length === 10 && <Form.Text>You can invite up to 10 friends at a time.</Form.Text>}
    <Button disabled={busy || recipientIds.length === 0} onClick={submit}>
      {busy ? "Sending…" : `Send invitation${recipientIds.length === 1 ? "" : "s"} (${recipientIds.length})`}
    </Button>
  </Stack>;
}

export function ResponseForm({ item, busy, save, revising = false }: {
  item: Invitation;
  busy: boolean;
  revising?: boolean;
  save: (answers: Answers, submit: boolean, version: string, draftQuestion?: number) => void;
}) {
  const [answers, setAnswers] = useState(item.answers ?? {});
  const [version] = useState(item.version);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(revising ? 1 : 0);
  const questions = item.questions ?? [];
  const question = questions[page - 1];
  const answered = questions.filter(({ id }) => hasAnswer(answers[id])).length;
  const unanswered = questions.findIndex(({ id }) => !hasAnswer(answers[id]));
  const resumePage = item.draftQuestion ?? (item.draftSavedAt && unanswered >= 0 ? unanswered + 1 : 1);
  function finish(submit: boolean) {
    const issue = validateAnswers(questions, answers, true);
    setError(issue ?? "");
    if (issue) {
      const invalid = questions.findIndex((question) => validateAnswers([question], answers, true));
      if (invalid >= 0) {
        setPreview(false);
        setPage(invalid + 1);
      }
      return;
    }
    if (submit) save(answers, true, version);
    else setPreview(true);
  }
  return <Stack gap={3}>
    <p className="mb-0"><BsLock aria-hidden /> Your submitted answers are shared with {item.sender.name}.</p>
    <div>
      <div className="small mb-1">{answered} of {questions.length} answered</div>
      <ProgressBar aria-label="Answering progress" now={answered} max={questions.length} />
    </div>
    {preview ? <AnswerPages questions={questions} answers={answers} /> : <section className={styles.preview} aria-label="Answer slambook">
      {question ? <div className={styles.previewPage} key={question.id}>
        <QuestionFields questions={[question]} answers={answers} startIndex={page - 1}
          onAnswer={busy ? undefined : (id, value) => setAnswers((current) => ({ ...current, [id]: value }))} />
      </div> : <BookCover title={item.title} description={item.description} cover={item.cover ?? "woodland"} />}
      <div className={styles.previewNavigation}>
        <Button size="sm" variant="outline-secondary" disabled={busy || page === 0}
          onClick={() => setPage(page - 1)}><BsArrowLeft aria-hidden /> Back</Button>
        <span role="status">{page === 0 ? "Cover" : `Question ${page} of ${questions.length}`}</span>
        <Button size="sm" variant="outline-primary" disabled={busy || page >= questions.length}
          onClick={() => setPage(page === 0 ? resumePage : page + 1)}>
          {page === 0 ? item.draftSavedAt ? "Resume draft" : "Open book" : "Next"} <BsArrowRight aria-hidden />
        </Button>
      </div>
    </section>}
    {error && <p className="text-danger mb-0" role="alert">{error}</p>}
    <div className="d-flex flex-wrap gap-2">
      {(page > 0 || questions.length === 0) && <>
        {!revising && <Button variant="outline-secondary" disabled={busy}
          onClick={() => save(answers, false, version, page || undefined)}>Save answer draft</Button>}
        <Button variant="outline-primary" disabled={busy} onClick={() => preview ? setPreview(false) : finish(false)}>
          {preview ? "Back to answers" : "Review answers"}
        </Button>
        <Button disabled={busy} onClick={() => finish(true)}>{revising ? "Resend response" : "Submit answers"}</Button>
      </>}
    </div>
  </Stack>;
}
