import type { Metadata } from "next";
import Slambook from "@/features/slambook/components/Slambook";

export const metadata: Metadata = { title: "Slambook" };

export default async function SlambookPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const { section } = await searchParams;
  return <Slambook section={typeof section === "string" ? section : undefined} />;
}
