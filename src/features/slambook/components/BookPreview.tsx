import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "react-bootstrap";
import { BsArrowLeft, BsArrowRight } from "react-icons/bs";
import { covers, type Cover } from "../covers";
import type { Answers, Book, Invitation } from "../types";
import { AnswerPages, QuestionFields } from "./QuestionFields";
import styles from "./slambook.module.css";

export function CoverArt({ cover }: { cover: Cover }) {
  return <span className={styles.coverArt} data-cover={cover} aria-hidden>
    <span>{covers[cover].symbol}</span>
  </span>;
}

export function BookCover({ title, description, cover, children }: {
  title: string;
  description: string;
  cover: Cover;
  children?: ReactNode;
}) {
  return <div className={styles.previewCover}>
    <CoverArt cover={cover} />
    <h3>{title.trim() || "Untitled slambook"}</h3>
    {description.trim() && <p>{description}</p>}
    {children}
  </div>;
}

function BookNavigation({ page, count, onPageChange, openLabel = "Open book" }: {
  page: number;
  count: number;
  onPageChange: (page: number) => void;
  openLabel?: string;
}) {
  return <div className={styles.previewNavigation}>
    <Button size="sm" variant="outline-secondary" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
      <BsArrowLeft aria-hidden /> Back
    </Button>
    <span role="status">{page === 0 ? "Cover" : `Question ${page} of ${count}`}</span>
    <Button size="sm" variant="outline-primary" disabled={page >= count} onClick={() => onPageChange(page + 1)}>
      {page === 0 ? openLabel : "Next"} <BsArrowRight aria-hidden />
    </Button>
  </div>;
}

export function ResponseKeepsake({ item }: { item: Invitation }) {
  const [page, setPage] = useState(0);
  const questions = item.questions ?? [];
  const question = questions[page - 1];
  return <section className={styles.preview} aria-label="Response keepsake">
    {question ? <div className={styles.previewPage} key={question.id}>
      <AnswerPages questions={[question]} answers={item.answers ?? {}} />
    </div> : <BookCover title={item.title} description={item.description} cover={item.cover ?? "woodland"}>
      <p>Answered by {item.recipient.name}</p>
    </BookCover>}
    {questions.length > 0 && <BookNavigation page={page} count={questions.length} onPageChange={setPage} openLabel="Open keepsake" />}
  </section>;
}

export default function BookPreview({ book, cover }: { book: Book; cover: Cover }) {
  const [page, setPage] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const question = book.questions[page - 1];
  return <section className={styles.preview} aria-label="Slambook preview">
    {question ? <div className={styles.previewPage} key={question.id}>
      <QuestionFields questions={[question]} answers={answers} startIndex={page - 1}
        onAnswer={(id, value) => setAnswers((current) => ({ ...current, [id]: value }))} />
    </div> : <BookCover title={book.title} description={book.description} cover={cover}>
      {book.questions.length === 0 && <p>Add a question to preview the inside pages.</p>}
    </BookCover>}
    <BookNavigation page={page} count={book.questions.length} onPageChange={setPage} />
  </section>;
}
