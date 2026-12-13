import { Col } from "react-bootstrap";
import CreatePageForm from "@/features/pages/components/CreatePageForm";

const CreatePage = () => {
  return (
    <Col xs={12} className="vstack gap-4">
      <CreatePageForm />
    </Col>
  );
};

export default CreatePage;
