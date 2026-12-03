"use client";

import { useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Alert, Button, Col, Form, Modal, Row } from "react-bootstrap";
import { useProfileAboutActions } from "../hooks/useProfileAbout";
import ProfileEditorModal from "./ProfileEditorModal";
import type { ExperienceInput, ProfileExperience } from "../types/profile";

const emptyExperience: ExperienceInput = { company: "", role: "", startDate: "", endDate: null };

function getFieldError(error: unknown, field: keyof ExperienceInput) {
  if (!isAxiosError<{ errors?: Record<string, unknown> }>(error) || error.response?.status !== 400) return;
  const errors = Object.entries(error.response.data?.errors ?? {});
  const messages = errors.find(([key]) => key.toLowerCase() === field.toLowerCase())?.[1];
  if (Array.isArray(messages)) return messages.find((message): message is string => typeof message === "string" && !!message.trim());
}

export default function EditExperience({ entry, onClose }: { entry?: ProfileExperience; onClose: () => void }) {
  const [original] = useState<ExperienceInput>(entry ?? emptyExperience);
  const [draft, setDraft] = useState(original);
  const { experience: save } = useProfileAboutActions();
  const today = new Date().toISOString().slice(0, 10);
  const companyError = getFieldError(save.error, "company");
  const roleError = getFieldError(save.error, "role");
  const startDateError = getFieldError(save.error, "startDate");
  const endDateError = getFieldError(save.error, "endDate");

  function updateField<K extends keyof ExperienceInput>(field: K, value: ExperienceInput[K]) {
    if (save.isError) save.reset();
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { company, role } = draft;
    save.mutate({ input: { ...draft, company: company.trim(), role: role.trim() }, id: entry?.id }, { onSuccess: onClose });
  }

  return (
    <ProfileEditorModal
      titleId="edit-profile-experience"
      dirty={draft.company !== original.company || draft.role !== original.role
        || draft.startDate !== original.startDate || draft.endDate !== original.endDate}
      saving={save.isPending}
      onClose={onClose}
    >
      {(requestClose) => (
        <Form onSubmit={submit}>
          <Modal.Header closeButton={!save.isPending}>
            <Modal.Title id="edit-profile-experience">{entry ? "Edit experience" : "Add experience"}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {save.isError && !companyError && !roleError && !startDateError && !endDateError && (
              <Alert variant="danger">Unable to save this experience. Try again.</Alert>
            )}
            <fieldset disabled={save.isPending}>
              <Form.Group controlId="experience-company" className="mb-3">
                <Form.Label>Company</Form.Label>
                <Form.Control required maxLength={120} value={draft.company} isInvalid={!!companyError} aria-invalid={!!companyError} aria-describedby={companyError ? "experience-company-error" : undefined} onChange={(event) => updateField("company", event.target.value)} />
                {companyError && <Form.Control.Feedback type="invalid" id="experience-company-error" role="alert">{companyError}</Form.Control.Feedback>}
              </Form.Group>
              <Form.Group controlId="experience-role" className="mb-3">
                <Form.Label>Role</Form.Label>
                <Form.Control required maxLength={120} value={draft.role} isInvalid={!!roleError} aria-invalid={!!roleError} aria-describedby={roleError ? "experience-role-error" : undefined} onChange={(event) => updateField("role", event.target.value)} />
                {roleError && <Form.Control.Feedback type="invalid" id="experience-role-error" role="alert">{roleError}</Form.Control.Feedback>}
              </Form.Group>
              <Row className="g-3">
                <Form.Group as={Col} xs={12} sm={6} controlId="experience-start-date">
                  <Form.Label>Start date</Form.Label>
                  <Form.Control type="date" required max={today} value={draft.startDate} isInvalid={!!startDateError} aria-invalid={!!startDateError} aria-describedby={startDateError ? "experience-start-date-error" : undefined} onChange={(event) => updateField("startDate", event.target.value)} />
                  {startDateError && <Form.Control.Feedback type="invalid" id="experience-start-date-error" role="alert">{startDateError}</Form.Control.Feedback>}
                </Form.Group>
                <Form.Group as={Col} xs={12} sm={6} controlId="experience-end-date">
                  <Form.Label>End date</Form.Label>
                  <Form.Control type="date" min={draft.startDate || undefined} value={draft.endDate ?? ""} isInvalid={!!endDateError} aria-invalid={!!endDateError} aria-describedby={endDateError ? "experience-end-date-help experience-end-date-error" : "experience-end-date-help"} onChange={(event) => updateField("endDate", event.target.value || null)} />
                  {endDateError && <Form.Control.Feedback type="invalid" id="experience-end-date-error" role="alert">{endDateError}</Form.Control.Feedback>}
                  <Form.Text id="experience-end-date-help">Leave blank for a current role.</Form.Text>
                </Form.Group>
              </Row>
            </fieldset>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="light" onClick={requestClose} disabled={save.isPending}>Cancel</Button>
            <Button type="submit" disabled={save.isPending || !draft.company.trim() || !draft.role.trim()}>
              {save.isPending ? "Saving..." : "Save experience"}
            </Button>
          </Modal.Footer>
        </Form>
      )}
    </ProfileEditorModal>
  );
}
