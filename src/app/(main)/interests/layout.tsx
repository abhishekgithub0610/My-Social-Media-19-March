"use client";
import {
  Col,
  Container,
  Offcanvas,
  OffcanvasBody,
  OffcanvasHeader,
  Row,
} from "react-bootstrap";
import { useLayoutContext } from "@/context/useLayoutContext";
import { FaSlidersH } from "react-icons/fa";
import type { ChildrenType } from "@/types/component";
import ProfilePanel, { ProfileNav } from "@/shared/components/layout/ProfilePanel";
import { profilePanelLinksData1 } from "@/assets/data/layout";

const FeedLayout = ({ children }: ChildrenType) => {
  const { startOffcanvas } = useLayoutContext();
  return (
    <>
      <main>
        <Container>
          <Row className="g-4">
            <Col lg={3}>
              <div className="d-flex align-items-center d-lg-none">
                <button
                  onClick={() => {
                    startOffcanvas.toggle();
                  }}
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
                <div className="d-none d-lg-block">
                  <ProfilePanel links={profilePanelLinksData1} />
                </div>

                <div className="d-lg-none">
                  <Offcanvas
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
            </Col>
            {children}
          </Row>
        </Container>
      </main>
    </>
  );
};

export default FeedLayout;
