"use client";

import Link from "next/link";
import { Dropdown } from "react-bootstrap";
import { BsPencilSquare, BsThreeDots } from "react-icons/bs";

export default function ProfileDetailMenu({ label, editHref }: { label: string; editHref: string }) {
  return (
    <Dropdown align="end">
      <Dropdown.Toggle
        variant="link"
        className="content-none text-secondary px-2 py-1"
        aria-label={`${label} options`}
      >
        <BsThreeDots aria-hidden="true" />
      </Dropdown.Toggle>
      <Dropdown.Menu>
        <Dropdown.Item as={Link} href={editHref}>
          <BsPencilSquare className="me-2" aria-hidden="true" />
          Edit
        </Dropdown.Item>
      </Dropdown.Menu>
    </Dropdown>
  );
}
