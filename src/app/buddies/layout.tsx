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
import useViewPort from "@/useViewPort"; // to be confirmed/deleted
import Navbar from "@/shared/components/layout/Navbar"; // ✅ add Navbar

const FeedLayout = ({ children }: ChildrenType) => {
  const { startOffcanvas } = useLayoutContext();
  const { width } = useViewPort();
  return (
    <>
      <Navbar />
      <main>
        <Container>
          <Row className="g-4">
            <Col lg={3}>
              <div className="d-flex align-items-center d-lg-none">
                <button
                  onClick={startOffcanvas.toggle}
                  className="border-0 bg-transparent"
                  type="button"
                  data-bs-toggle="offcanvas"
                  data-bs-target="#offcanvasSideNavbar"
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
                {width >= 992 ? (
                  <div className="d-block px-2 px-lg-0">
                    <ProfilePanel links={profilePanelLinksData1} />
                  </div>
                ) : (
                  <Offcanvas
                    show={startOffcanvas.open}
                    placement="start"
                    onHide={startOffcanvas.toggle}
                    tabIndex={-1}
                    id="offcanvasSideNavbar"
                    className="w-75"
                  >
                    <OffcanvasHeader closeButton />

                    <OffcanvasBody className="d-block px-2 px-lg-0">
                      <div>
                        <ProfilePanel links={profilePanelLinksData1} onNavigate={startOffcanvas.toggle} />
                      </div>
                    </OffcanvasBody>
                  </Offcanvas>
                )}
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
