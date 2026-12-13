import { Col } from "react-bootstrap";
import PageList from "@/features/pages/components/PageList";
import { Metadata } from "next";
export const metadata: Metadata = {
  title: "Pages",
};
const Pages = () => {
  return (
    <Col xs={12} className="vstack gap-4">
      {/* 📄 SERVER COMPONENT */}
      <PageList />
    </Col>
  );
};
export default Pages;
