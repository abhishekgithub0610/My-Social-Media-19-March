import { Col } from "react-bootstrap";
import { Metadata } from "next";
import BuddyList from "@/features/buddies/components/BuddyList";
export const metadata: Metadata = {
  title: "Buddies",
};
const Buddies = () => {
  return (
    <Col xs={12} className="vstack gap-4">
      {/* 📄 SERVER COMPONENT */}
      <BuddyList />
    </Col>
  );
};
export default Buddies;
