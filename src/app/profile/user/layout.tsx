"use client";
import ProfileExperienceCard from "@/features/profile/components/ProfileExperienceCard";
import ProfilePhotos from "@/features/profile/components/ProfilePhotos";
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
  BsGear,
  BsGraphUp,
  BsLock,
  BsPencilFill,
  BsThreeDots,
} from "react-icons/bs";
import { PROFILE_MENU_ITEMS } from "@/assets/data/menu-items";
import background5 from "@/assets/images/bg/05.jpg";
import UserAboutCard from "@/features/profile/components/UserAboutCard";
import { useProfile } from "@/features/profile/hooks/useProfile";
import { useAuthStore } from "@/features/account/store/authStore";

const UserProfileLayout = ({ children }: ChildrenType) => {
  const pathName = usePathname();
  const router = useRouter();
  const isAboutPage = pathName === "/profile/user/about";
  const { user: currentuser, isHydrated } = useAuthStore();
  const { data: user, isError } = useProfile(currentuser?.id);

  if (isHydrated && !currentuser) {
    return (
      <div className="text-center p-5">
        <Link href="/sign-in">Sign in</Link> to view your profile.
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center p-5" role="status">
        {isError ? "Unable to load profile." : "Loading profile..."}
      </div>
    );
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
                        {user.profilePicture && (
                          <Image
                            className="avatar-img rounded-circle border border-white border-3"
                            src={`http://localhost:7120/${user.profilePicture}`}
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
                      <h1 className="mb-0 h5 text-nowrap">{user.fullName}</h1>
                    </div>
                    <div className="d-flex mt-3 justify-content-center ms-sm-auto">
                      {user.isOwner && (
                        <>
                          <Button
                            variant="primary-soft"
                            className="me-2"
                            onClick={() => router.push("/dashboard/insights")}
                          >
                            <BsGraphUp size={18} className="me-1" />
                            Insights
                          </Button>
                          <Button
                            variant="danger-soft"
                            className="me-2"
                            onClick={() => router.push(`/settings/account`)}
                          >
                            <BsPencilFill size={19} className="pe-1" />
                            Edit Profile
                          </Button>
                        </>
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
                      <BsBriefcase className="me-1" />
                      User Profile
                    </li>
                  </ul>
                </CardBody>
                <CardFooter className="card-footer mt-3 pt-2 pb-0">
                  <ul className="nav nav-bottom-line align-items-center justify-content-center justify-content-md-start mb-0 border-0">
                    {PROFILE_MENU_ITEMS.map((item) => {
                      let href = item.url;
                      if (item.key === "profile-posts") href = "/profile/user";
                      if (item.key === "profile-about") href = "/profile/user/about";

                      const active = pathName === href || (
                        item.key !== "profile-posts" &&
                        Boolean(href && pathName.startsWith(href + "/"))
                      );

                      return (
                        <li className="nav-item" key={item.key}>
                          <Link
                            className={clsx("nav-link", { active })}
                            href={href ?? ""}
                            aria-current={active ? "page" : undefined}
                          >
                            {item.label}{" "}
                            {item.badge && (
                              <span className="badge bg-success bg-opacity-10 text-success small">
                                {item.badge.text}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </CardFooter>
              </Card>
              {children}
            </Col>
            <Col lg={4}>
              <Row className="g-4">
                <Col md={6} lg={12}>
                  <UserAboutCard user={user} />
                </Col>
                {isAboutPage && user.isOwner && (
                  <Col md={6} lg={12}>
                    <ProfileExperienceCard />
                  </Col>
                )}
                <Col md={6} lg={12}>
                  <ProfilePhotos key={user.id} kind="user" id={user.id} picture={user.profilePicture} isOwner={user.isOwner} />
                </Col>
              </Row>
            </Col>
          </Row>
        </Container>
      </main>
    </>
  );
};

export default UserProfileLayout;
