import { AppHeader } from "@/components/app-shell/app-header";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireActor } from "@/lib/identity/actor";
import { requireSession } from "@/lib/identity/session";
import type { SessionUser } from "@/types/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, actor] = await Promise.all([
    requireSession(),
    requireActor(),
  ]);
  const user: SessionUser = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
    permissions: [...actor.permissions],
  };
  return (
    <SidebarProvider>
      <AppSidebar user={user} />
      <SidebarInset>
        <AppHeader />
        <div className="flex flex-1 flex-col gap-6 app-canvas p-4 md:p-6 lg:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
