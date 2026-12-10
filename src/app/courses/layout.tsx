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
import { coursePanelLinksData } from "@/assets/data/layout";
import useViewPort from "@/useViewPort"; // to be confirmed/deleted
import Navbar from "@/shared/components/layout/Navbar"; // ✅ add Navbar
import CoursePanel from "@/shared/components/layout/CoursePanel";

const CourseLayout = ({ children }: ChildrenType) => {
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

              <nav className="navbar navbar-expand-lg mx-0">
                {width >= 992 ? (
                  <div className="d-block px-2 px-lg-0">
                    <CoursePanel links={coursePanelLinksData} />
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
                        <CoursePanel links={coursePanelLinksData} />
                      </div>
                    </OffcanvasBody>
                  </Offcanvas>
                )}
              </nav>
            </Col>
            {children}
          </Row>
        </Container>
      </main>
    </>
  );
};

export default CourseLayout;
