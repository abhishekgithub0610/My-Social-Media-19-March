import { Col } from "react-bootstrap";
import BuddyProfile from "@/features/buddies/components/BuddyProfile";

export default async function BuddyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Col xs={12}><BuddyProfile id={id} /></Col>;
}
