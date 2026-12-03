"use client";

import { useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, CardTitle, Modal } from "react-bootstrap";
import { BsBriefcase, BsPlusLg } from "react-icons/bs";
import { useProfileAbout, useProfileAboutActions } from "../hooks/useProfileAbout";
import type { ProfileExperience } from "../types/profile";
import EditExperience from "./EditExperience";

const monthYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

export default function ProfileExperienceCard() {
  const { data, isPending, isError } = useProfileAbout(true);
  const { remove } = useProfileAboutActions();
  const [editor, setEditor] = useState<{ entry?: ProfileExperience }>();
  const [deleting, setDeleting] = useState<ProfileExperience>();

  function closeDelete() {
    remove.reset();
    setDeleting(undefined);
  }

  return (
    <Card id="profile-experience">
      <CardHeader className="d-flex align-items-center justify-content-between border-0 pb-0">
        <CardTitle as="h2" className="h5 mb-0">Experience</CardTitle>
        <Button variant="primary-soft" size="sm" aria-label="Add experience" onClick={() => setEditor({})}>
          <BsPlusLg aria-hidden="true" />
        </Button>
      </CardHeader>
      <CardBody>
        {isPending && <p role="status" className="text-muted mb-0">Loading experience...</p>}
        {isError && <p role="alert" className="text-muted mb-0">Unable to load experience.</p>}
        {data?.experience.length === 0 && <p className="text-muted mb-0">No experience added yet.</p>}
        {!!data?.experience.length && (
          <ul className="list-unstyled d-flex flex-column gap-3 mb-0">
            {data.experience.map((entry) => (
              <li key={entry.id} className="d-flex align-items-start gap-3">
                <span className="icon-md rounded-circle bg-primary bg-opacity-10 text-primary flex-shrink-0">
                  <BsBriefcase aria-hidden="true" />
                </span>
                <div className="text-break">
                  <h3 className="h6 mb-0">{entry.company}</h3>
                  <p className="mb-0">{entry.role}</p>
                  <p className="small text-muted mb-1">
                    {monthYear.format(new Date(entry.startDate))} – {entry.endDate ? monthYear.format(new Date(entry.endDate)) : "Present"}
                  </p>
                  <div className="d-flex flex-wrap gap-2">
                    <Button size="sm" variant="primary-soft" onClick={() => setEditor({ entry })}>Edit</Button>
                    <Button size="sm" variant="danger-soft" onClick={() => setDeleting(entry)}>Remove</Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      {editor && <EditExperience entry={editor.entry} onClose={() => setEditor(undefined)} />}
      {deleting && (
        <Modal show onHide={remove.isPending ? undefined : closeDelete} aria-labelledby="remove-profile-experience">
          <Modal.Header closeButton={!remove.isPending}>
            <Modal.Title id="remove-profile-experience">Remove experience?</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {remove.isError && <Alert variant="danger">Unable to remove this experience. Try again.</Alert>}
            <p className="mb-0 text-break">{deleting.role} at {deleting.company} will be removed from your profile.</p>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="light" disabled={remove.isPending} onClick={closeDelete}>Cancel</Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(deleting.id, { onSuccess: closeDelete })}>
              {remove.isPending ? "Removing..." : "Remove experience"}
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </Card>
  );
}
