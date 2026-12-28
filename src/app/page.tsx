import { redirect } from "next/navigation";

import { RootLaunchRedirect } from "@/components/auth/root-launch-redirect";
import { getSession } from "@/lib/auth/session";

export default async function RootPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <RootLaunchRedirect />;
}
