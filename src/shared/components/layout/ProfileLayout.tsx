"use client";
import {
  Offcanvas,
  OffcanvasBody,
  OffcanvasHeader,
} from "react-bootstrap";
import { useLayoutContext } from "@/context/useLayoutContext";
import { FaSlidersH } from "react-icons/fa";
import type { ChildrenType } from "@/types/component";
import ProfilePanel, { ProfileNav } from "@/shared/components/layout/ProfilePanel";
import { profilePanelLinksData1 } from "@/assets/data/layout";
import styles from "./ProfileLayout.module.css";

export default function ProfileLayout({ children, feed = false }: ChildrenType & { feed?: boolean }) {
  const { startOffcanvas } = useLayoutContext();
  return (
    <div className={styles.layout}>
      <div className={styles.profile}>
        <div className="d-flex align-items-center d-lg-none">
          <button
            onClick={startOffcanvas.toggle}
            className="border-0 bg-transparent"
            type="button"
            aria-controls="offcanvasSideNavbar"
          >
            <span className="btn btn-primary">
              <FaSlidersH />
            </span>
            <span className="h6 mb-0 fw-bold d-lg-none ms-2">
              My profile
            </span>
          </button>
        </div>

        <ProfileNav>
          <div className="d-none d-lg-block w-100">
            <ProfilePanel links={profilePanelLinksData1} />
          </div>

          <div className="d-lg-none">
            <Offcanvas
              id="offcanvasSideNavbar"
              show={startOffcanvas.open}
              onHide={startOffcanvas.toggle}
              placement="start"
              className="w-75"
            >
              <OffcanvasHeader closeButton />
              <OffcanvasBody>
                <ProfilePanel links={profilePanelLinksData1} onNavigate={startOffcanvas.toggle} />
              </OffcanvasBody>
            </Offcanvas>
          </div>
        </ProfileNav>
      </div>
      {feed ? children : <div className={styles.content}>{children}</div>}
    </div>
  );
}
