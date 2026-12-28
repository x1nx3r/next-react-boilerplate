import { cookies } from "next/headers";

import { AppHeader } from "@/components/app-shell/app-header";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { MobileBottomNav } from "@/components/app-shell/mobile-bottom-nav";
import { getUnreadNotificationCount } from "@/components/notifications/queries";
import { ImpersonationBanner } from "@/components/identity/impersonation-banner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { APPROVAL_PERMISSIONS } from "@/config/navigation";
import { can, hasAny } from "@/lib/identity/authorize";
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
  const [session, actor, cookieStore] = await Promise.all([
    requireSession(),
    requireActor(),
    cookies(),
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
  const sidebarDefaultOpen = cookieStore.get("sidebar_state")?.value === "true";
  const canAttendance =
    can(actor, "hris.self.read") || can(actor, "hris.attendance.read");
  const canLeave = can(actor, "hris.leave.read");
  const workHref = hasAny(actor, APPROVAL_PERMISSIONS)
    ? "/approvals"
    : "/notifications";
  return (
    <SidebarProvider defaultOpen={sidebarDefaultOpen}>
      <AppSidebar user={user} />
      <SidebarInset>
        <AppHeader
          user={user}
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
        <div className="flex flex-1 flex-col gap-6 app-canvas px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:p-6 lg:p-8">
          {children}
        </div>
      </SidebarInset>
      <MobileBottomNav
        canAttendance={canAttendance}
        canLeave={canLeave}
        workHref={workHref}
        unreadCount={unreadCount}
      />
    </SidebarProvider>
  );
}
