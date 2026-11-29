import { Col } from "react-bootstrap";
import BuddyProfile from "@/features/buddies/components/BuddyProfile";

export default async function BuddyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Col md={10} lg={8}><BuddyProfile id={id} /></Col>;
}
