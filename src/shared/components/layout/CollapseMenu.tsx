"use client";

import { Collapse } from "react-bootstrap";
import NavbarSearch from "@/features/search/NavbarSearch";

type Props = {
  open: boolean;
  isSearch?: boolean;
};

const CollapseMenu = ({ open, isSearch }: Props) => {
  return (
    <Collapse in={open} className="navbar-collapse">
      <div>
        {isSearch && (
          <div className="nav mt-3 mt-lg-0 flex-nowrap align-items-center px-4 px-lg-0">
            <div className="nav-item w-100">
              <NavbarSearch mobileOpen={open} />
            </div>
          </div>
        )}

        {/* Future: AppMenu */}
      </div>
    </Collapse>
  );
};

export default CollapseMenu;
