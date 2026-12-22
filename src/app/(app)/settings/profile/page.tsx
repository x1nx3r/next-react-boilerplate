import { ProfileForm } from "@/components/settings/profile-form";
import { requireSession } from "@/lib/identity/session";

export default async function ProfileSettingsPage() {
  const session = await requireSession();
  return (
    <div className="flex flex-col gap-6">
      <ProfileForm
        user={{
          name: session.user.name,
          email: session.user.email,
          phoneNumber: session.user.phoneNumber,
          jobTitle: session.user.jobTitle,
        }}
      />
    </div>
  );
}
