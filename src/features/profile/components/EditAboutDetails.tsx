"use client";

import { useRef, useState, type FormEvent } from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import { useProfileAboutActions } from "../hooks/useProfileAbout";
import ProfileEditorModal from "./ProfileEditorModal";
import type { AboutDetails } from "../types/profile";

const fields = [
  { key: "location", label: "Lives in", maxLength: 120 },
  { key: "relationshipStatus", label: "Relationship status", maxLength: 60 },
  { key: "education", label: "Education", maxLength: 160 },
] as const;

export default function EditAboutDetails({ details, initialField, onClose }: {
  details: AboutDetails;
  initialField?: keyof AboutDetails;
  onClose: () => void;
}) {
  const [original] = useState(details);
  const [draft, setDraft] = useState(original);
  const initialInput = useRef<HTMLInputElement>(null);
  const { details: save } = useProfileAboutActions();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate(draft, { onSuccess: onClose });
  }

  return (
    <ProfileEditorModal
      titleId="edit-about-details"
      dirty={fields.some(({ key }) => (draft[key] ?? "") !== (original[key] ?? ""))}
      saving={save.isPending}
      onClose={onClose}
      onEntered={() => {
        initialInput.current?.focus();
        initialInput.current?.select();
      }}
    >
      {(requestClose) => (
        <Form onSubmit={submit}>
          <Modal.Header closeButton={!save.isPending}>
            <Modal.Title id="edit-about-details">Edit profile details</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {save.isError && <Alert variant="danger">Unable to save your profile details. Try again.</Alert>}
            {fields.map(({ key, label, maxLength }) => (
              <Form.Group key={key} controlId={`about-${key}`} className="mb-3">
                <Form.Label>{label}</Form.Label>
                <Form.Control
                  ref={key === initialField ? initialInput : undefined}
                  maxLength={maxLength}
                  value={draft[key] ?? ""}
                  disabled={save.isPending}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                />
              </Form.Group>
            ))}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="light" onClick={requestClose} disabled={save.isPending}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving..." : "Save changes"}</Button>
          </Modal.Footer>
        </Form>
      )}
    </ProfileEditorModal>
  );
}
