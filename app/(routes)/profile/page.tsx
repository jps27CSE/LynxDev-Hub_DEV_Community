import type { Metadata } from "next";
import ProfileForm from "./_components/ProfileForm";
import AiKeySection from "./_components/AiKeySection";

export const metadata: Metadata = {
  title: "Profile",
  description: "Manage your profile and AI key settings.",
};

export default function ProfilePage() {
  return (
    <ProfileForm>
      <AiKeySection />
    </ProfileForm>
  );
}
