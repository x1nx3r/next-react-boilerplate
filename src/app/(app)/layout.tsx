import { AppHeader } from "@/components/app-shell/app-header";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { getUnreadNotificationCount } from "@/components/notifications/queries";
import { ImpersonationBanner } from "@/components/identity/impersonation-banner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireActor } from "@/lib/identity/actor";
import { getActiveImpersonation } from "@/lib/identity/queries";
import { requireSession } from "@/lib/identity/session";
import { getActorProfilePhotoUrl } from "@/lib/people/profile-photo";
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
  const [activeImpersonation, unreadCount, photoUrl] = await Promise.all([
    actor.impersonation ? getActiveImpersonation(actor) : Promise.resolve(null),
    getUnreadNotificationCount(actor),
    getActorProfilePhotoUrl(actor),
  ]);
  const user: SessionUser = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
    permissions: [...actor.permissions],
    photoUrl,
  };
  return (
    <SidebarProvider>
      <AppSidebar user={user} />
      <SidebarInset>
        <AppHeader
          unreadCount={unreadCount}
          permissions={[...actor.permissions]}
        />
        {activeImpersonation ? (
          <ImpersonationBanner
            impersonation={{
              sessionId: activeImpersonation.id,
              actorName: activeImpersonation.actor.name,
              actorEmail: activeImpersonation.actor.email,
              targetName: activeImpersonation.target.name,
              targetEmail: activeImpersonation.target.email,
              mode: activeImpersonation.mode,
              expiresAt: activeImpersonation.expiresAt.toISOString(),
            }}
          />
        ) : null}
        <div className="flex flex-1 flex-col gap-6 app-canvas p-4 md:p-6 lg:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
