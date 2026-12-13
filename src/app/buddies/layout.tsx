import type { ChildrenType } from "@/types/component";
import ProfileLayout from "@/shared/components/layout/ProfileLayout";
import Navbar from "@/shared/components/layout/Navbar";

export default function Layout({ children }: ChildrenType) {
  return (
    <>
      <Navbar />
      <main>
        <ProfileLayout>{children}</ProfileLayout>
      </main>
    </>
  );
}
