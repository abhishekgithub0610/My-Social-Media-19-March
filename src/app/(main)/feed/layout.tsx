import type { ChildrenType } from "@/types/component";
import ProfileLayout from "@/shared/components/layout/ProfileLayout";

export default function Layout({ children }: ChildrenType) {
  return <ProfileLayout feed>{children}</ProfileLayout>;
}
