"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card, CardBody, CardHeader, CardTitle, Col, Row } from "react-bootstrap";
import { BsBriefcase, BsCalendarDate, BsEnvelope, BsGeoAlt, BsHeart, BsTag } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import ProfileDetailMenu from "@/shared/components/ui/ProfileDetailMenu";
import { useProfile } from "../hooks/useProfile";
import { useProfileInterests } from "../hooks/useProfileInterests";
import { useProfileAbout } from "../hooks/useProfileAbout";
import type { AboutDetails, ProfileExperience } from "../types/profile";
import EditAboutDetails from "./EditAboutDetails";
import EditExperience from "./EditExperience";
import { formatBirthday } from "../utils/formatBirthday";

const accountSettings = "/settings/account";

export default function ProfileAbout() {
  const userId = useAuthStore((state) => state.user?.id);
  const { data: user, isError } = useProfile(userId);
  const { interests, isLoading: interestsLoading, isError: interestsError } =
    useProfileInterests(Boolean(user?.isOwner));

  const { data: about, isError: aboutError } = useProfileAbout(Boolean(user?.isOwner));
  const [editor, setEditor] = useState<"details" | keyof AboutDetails | { entry?: ProfileExperience }>();

  if (!user) {
    return <p role="status">{isError ? "Unable to load profile." : "Loading profile..."}</p>;
  }

  const currentRole = about?.experience.find(({ endDate }) => !endDate);

  function openFieldEditor(field: "workplace" | keyof AboutDetails) {
    setEditor(field === "workplace" ? { entry: currentRole } : field);
  }

  const details = [
    { label: "Born", icon: BsCalendarDate, value: formatBirthday(user.dateOfBirth), editable: true },
    { label: "Status", icon: BsHeart, value: about?.details.relationshipStatus },
    { label: "Job title", icon: BsBriefcase, value: currentRole?.role },
    { label: "Lives in", icon: BsGeoAlt, value: about?.details.location, add: { label: "Add location", editor: "location" } as const },
    { label: "Email", icon: BsEnvelope, value: user.email, editable: true },
    { label: "Workplace", icon: BsBriefcase, value: currentRole?.company, add: { label: "Add workplace", editor: "workplace" } as const },
    { label: "Education", icon: BsBriefcase, value: about?.details.education, add: { label: "Add education", editor: "education" } as const },
  ];

  return (
    <>
      <Card>
        <CardHeader className="d-flex align-items-center justify-content-between gap-2 border-0 pb-0">
          <CardTitle as="h2" className="h5 mb-0">Profile Info</CardTitle>
          {user.isOwner && about && (
            <Button variant="primary-soft" size="sm" onClick={() => setEditor("details")}>Edit details</Button>
          )}
        </CardHeader>
        <CardBody>
          <section className="rounded border px-3 py-2 mb-3">
            <div className="d-flex align-items-center justify-content-between">
              <h3 className="h6 mb-0">Overview</h3>
              {user.isOwner && <ProfileDetailMenu label="Overview" editHref={accountSettings} />}
            </div>
            <p className="text-break mt-2 mb-3">
              {user.bio?.trim() || "No overview added yet."}
            </p>
          </section>
          {aboutError && <p role="alert">Unable to load your additional profile details.</p>}
          <Row className="g-4">
            {details.map(({ label, icon: Icon, value, editable, add }) => (
              <Col sm={6} key={label}>
                {user.isOwner && about && !value && add ? (
                  <Button variant="dashed" className="w-100 h-100" onClick={() => openFieldEditor(add.editor)}>
                    <Icon className="me-2" aria-hidden="true" />
                    {add.label}
                  </Button>
                ) : (
                  <div className="d-flex align-items-center justify-content-between gap-2 rounded border px-3 py-2 h-100">
                    <p className="mb-0 text-break">
                      <Icon className="me-2" aria-hidden="true" />
                      {label}: {value ? <strong>{value}</strong> : <span className="text-muted">Not available</span>}
                    </p>
                    {user.isOwner && editable && (
                      <ProfileDetailMenu label={label} editHref={accountSettings} />
                    )}
                    {user.isOwner && value && add && (
                      <Button
                        variant="primary-soft"
                        size="sm"
                        aria-label={add.label.replace("Add ", "Edit ")}
                        onClick={() => openFieldEditor(add.editor)}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                )}
              </Col>
            ))}
          </Row>
        </CardBody>
      </Card>
      {typeof editor === "object" && <EditExperience entry={editor.entry} onClose={() => setEditor(undefined)} />}
      {typeof editor === "string" && about && (
        <EditAboutDetails
          details={about.details}
          initialField={editor === "details" ? undefined : editor}
          onClose={() => setEditor(undefined)}
        />
      )}
      {user.isOwner && (
        <Card>
          <CardHeader className="d-flex align-items-center justify-content-between gap-2 border-0 pb-0">
            <CardTitle as="h2" className="h5 mb-0">Interests</CardTitle>
            <Link href="/settings/interests" className="btn btn-primary-soft btn-sm">
              Manage interests
            </Link>
          </CardHeader>
          <CardBody>
            {interestsError || interestsLoading || !interests.length ? (
              <p className="text-muted mb-0" role="status">
                {interestsError ? "Unable to load interests." : interestsLoading ? "Loading interests..." : "No interests selected yet."}
              </p>
            ) : (
              <Row as="ul" className="g-4 list-unstyled mb-0">
                {interests.map(({ id, name }) => (
                  <Col as="li" sm={6} lg={4} className="d-flex align-items-center gap-2" key={id}>
                    <span className="icon-md rounded-circle bg-primary bg-opacity-10 text-primary">
                      <BsTag aria-hidden="true" />
                    </span>
                    <strong className="text-break">{name}</strong>
                  </Col>
                ))}
              </Row>
            )}
          </CardBody>
        </Card>
      )}
    </>
  );
}
