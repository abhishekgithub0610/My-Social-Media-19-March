"use client";
import { useState } from "react";
import Link from "next/link";
import { BsChatLeftTextFill, BsGearFill } from "react-icons/bs";
import LogoBox from "./LogoBox";
import CollapseMenu from "./CollapseMenu";
import MobileMenuToggle from "./MobileMenuToggle";
import NotificationDropdown from "./NotificationDropdown";
import ProfileDropdown from "./ProfileDropdown";
import StyledHeader from "./StyledHeader";
import { useAuthStore } from "@/features/account/store/authStore";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { user } = useAuthStore();

  if (!user && !isLoggingOut) return null;
  return (
    <StyledHeader>
      <div className="container-fluid px-3 px-xl-4">
        <LogoBox />
        <MobileMenuToggle open={open} setOpen={setOpen} />
        <CollapseMenu open={open} isSearch />
        {/* <MobileMenuToggle />

        <CollapseMenu isSearch /> */}

        <ul className="nav flex-nowrap align-items-center ms-sm-3 list-unstyled">
          <li className="nav-item ms-2">
            <Link
              className="nav-link bg-light icon-md btn btn-light p-0"
              href="/messages"
            >
              <BsChatLeftTextFill size={15} />
            </Link>
          </li>

          <NotificationDropdown />

          <ProfileDropdown onLogoutStart={() => setIsLoggingOut(true)} />
        </ul>
      </div>
    </StyledHeader>
  );
};

export default Navbar;
