"use client";
import AboutCard from "@/shared/components/ui/AboutCard";
import ProfilePhotos from "@/features/profile/components/ProfilePhotos";
import { PageContext } from "@/context/PageContext";
import type { ChildrenType } from "@/types/component";
import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Navbar from "@/shared/components/layout/Navbar";
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  Col,
  Container,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownToggle,
  Row,
} from "react-bootstrap";
import {
  BsBookmark,
  BsBriefcase,
  BsEnvelope,
  BsGear,
  BsLink45Deg,
  BsTag,
  BsLock,
  BsPencilFill,
  BsThreeDots,
} from "react-icons/bs";
import { PROFILE_MENU_ITEMS } from "@/assets/data/menu-items";
import background5 from "@/assets/images/bg/05.jpg";
import { useEffect, useState } from "react";
import { getPageById } from "@/features/pages/services/pagesApi";
import { usePageId } from "@/shared/hooks/usePageId";
import { PageType } from "@/shared/types/PageType";

const PageProfileLayout = ({ children }: ChildrenType) => {
  const pathName = usePathname();
  const pageId = usePageId();
  const router = useRouter();
  const [page, setPage] = useState<PageType | null>(null);
  useEffect(() => {
    if (pageId) {
      getPageById(pageId).then((data) => {
        setPage(data);
      });
    }
  }, [pageId]);
  // ✅ GUARD
  if (!page) {
    return <div className="text-center p-5">Loading page...</div>;
  }
  return (
    <>
      <Navbar />
      <main>
        <Container>
          <Row className="g-4">
            <Col lg={8} className="d-flex flex-column gap-4">
              <Card>
                <div
                  className="h-200px rounded-top"
                  style={{
                    backgroundImage: `url(${background5.src})`,
                    backgroundPosition: "center",
                    backgroundSize: "cover",
                    backgroundRepeat: "no-repeat",
                  }}
                />
                <CardBody className="py-0">
                  <div className="d-sm-flex align-items-start text-center text-sm-start w-100">
                    <div>
                      <div className="avatar avatar-xxl mt-n5 mb-3">
                        {page?.pageImageUrl && (
                          <Image
                            className="avatar-img rounded-circle border border-white border-3"
                            src={`http://localhost:7120/${page.pageImageUrl}`}
                            alt="avatar"
                            width={120}
                            height={120}
                            unoptimized
                          />
                        )}
                      </div>
                    </div>
                    {/* <div className="ms-sm-4 mt-sm-3"> */}
                    <div className="ms-sm-4 mt-sm-3 flex-grow-1 min-w-0">
                      <h1 className="mb-0 h5 text-nowrap">
                        {page?.displayName}
                      </h1>
                    </div>
                    <div className="d-flex mt-3 justify-content-center ms-sm-auto">
                      {page?.isOwner && (
                        <Button
                          variant="danger-soft"
                          className="me-2"
                          onClick={() => router.push(`/pages/${page.id}/edit`)}
                        >
                          <BsPencilFill size={19} className="pe-1" /> Edit
                          profile
                        </Button>
                      )}
                      <Dropdown>
                        <DropdownToggle
                          as="a"
                          className="icon-md btn btn-light content-none"
                          type="button"
                          id="profileAction2"
                          data-bs-toggle="dropdown"
                          aria-expanded="false"
                        >
                          <span>
                            {" "}
                            <BsThreeDots />
                          </span>
                        </DropdownToggle>
                        <DropdownMenu
                          className="dropdown-menu-end"
                          aria-labelledby="profileAction2"
                        >
                          <li>
                            <DropdownItem href="#">
                              <b>Coming Soon...</b>
                            </DropdownItem>
                          </li>
                          <li>
                            <DropdownItem href="#">
                              {" "}
                              <BsBookmark size={22} className="fa-fw pe-2" />
                              Share profile in a message
                            </DropdownItem>
                          </li>
                          <li></li>
                          <li>
                            <DropdownItem href="#">
                              {" "}
                              <BsLock size={22} className="fa-fw pe-2" />
                              Lock profile
                            </DropdownItem>
                          </li>
                          <li>
                            <hr className="dropdown-divider" />
                          </li>
                          <li>
                            <DropdownItem href="#">
                              {" "}
                              <BsGear size={22} className="fa-fw pe-2" />
                              Profile settings
                            </DropdownItem>
                          </li>
                        </DropdownMenu>
                      </Dropdown>
                    </div>
                  </div>
                  <ul className="list-inline mb-0 text-center text-sm-start mt-3 mt-sm-0">
                    <li className="list-inline-item">
                      <BsBriefcase className="me-1" /> {page?.aboutPage}
                    </li>
                  </ul>
                </CardBody>
                <CardFooter className="card-footer mt-3 pt-2 pb-0">
                  <ul className="nav nav-bottom-line align-items-center justify-content-center justify-content-md-start mb-0 border-0">
                    {PROFILE_MENU_ITEMS.map((item, idx) => (
                      <li className="nav-item" key={idx}>
                        {" "}
                        <Link
                          className={clsx("nav-link", {
                            active:
                              (item.url && pathName.startsWith(item.url)) ||
                              (pathName === "/profile" &&
                                item.url === "/profile/page"),
                          })}
                          href={item.url ?? ""}
                        >
                          {" "}
                          {item.label}{" "}
                          {item.badge && (
                            <span className="badge bg-success bg-opacity-10 text-success small">
                              {" "}
                              {item.badge.text}
                            </span>
                          )}{" "}
                        </Link>{" "}
                      </li>
                    ))}
                  </ul>
                </CardFooter>
              </Card>
              <PageContext.Provider value={page}>
                {children}
              </PageContext.Provider>{" "}
            </Col>
            <Col lg={4}>
              <Row className="g-4">
                <Col md={6} lg={12}>
                  <AboutCard
                    description={page.aboutPage}
                    details={[
                      { label: "Category", value: page.category, icon: <BsTag /> },
                      { label: "Email", value: page.email, icon: <BsEnvelope /> },
                      { label: "Website", value: page.url, icon: <BsLink45Deg /> },
                    ]}
                  />
                </Col>
                <Col md={6} lg={12}>
                  <ProfilePhotos key={page.id} kind="page" id={page.id} picture={page.pageImageUrl} isOwner={page.isOwner} />
                </Col>
              </Row>
            </Col>
          </Row>
        </Container>
      </main>
    </>
  );
};

export default PageProfileLayout;
