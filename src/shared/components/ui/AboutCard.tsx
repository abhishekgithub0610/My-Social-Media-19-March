"use client";

import type { ReactNode } from "react";
import { Card, CardBody, CardHeader, CardTitle } from "react-bootstrap";

type AboutDetail = {
  label: string;
  value?: string;
  icon: ReactNode;
};

export default function AboutCard({
  description,
  details,
}: {
  description?: string;
  details: AboutDetail[];
}) {
  const visibleDetails = details.filter(({ value }) => value?.trim());

  return (
    <Card>
      <CardHeader className="border-0 pb-0">
        <CardTitle>About</CardTitle>
      </CardHeader>
      <CardBody className="pt-0">
        {description?.trim() && (
          <p className={visibleDetails.length ? "text-break mb-3" : "text-break mb-0"}>
            {description}
          </p>
        )}
        {visibleDetails.length > 0 && (
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {visibleDetails.map(({ label, value, icon }) => (
              <li className="text-break" key={label}>
                <span className="me-2" aria-hidden="true">
                  {icon}
                </span>
                {label}: <strong>{value}</strong>
              </li>
            ))}
          </ul>
        )}
        {!description?.trim() && visibleDetails.length === 0 && (
          <p className="text-muted mb-0">No details have been added yet.</p>
        )}
      </CardBody>
    </Card>
  );
}
