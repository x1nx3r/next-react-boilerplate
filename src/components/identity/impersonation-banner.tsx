import { AlertTriangleIcon } from "@x1nx3r/altics-react-icons";
import { getLocale, getTranslations } from "next-intl/server";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { EndImpersonationButton } from "./end-impersonation-button";

export type ImpersonationBannerProps = {
  sessionId: string;
  actorName: string;
  actorEmail: string;
  targetName: string;
  targetEmail: string;
  mode: string;
  expiresAt: string;
};

export async function ImpersonationBanner({
  impersonation,
}: {
  impersonation: ImpersonationBannerProps;
}) {
  const [t, locale] = await Promise.all([
    getTranslations("impersonation"),
    getLocale(),
  ]);
  const modeLabel =
    impersonation.mode === "READ_WRITE" ? "READ_WRITE" : "READ_ONLY";
  const formattedExpiry = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeStyle: "short", timeZone: APP_TIME_ZONE },
  ).format(new Date(impersonation.expiresAt));
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-warning" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-medium text-foreground">
            {t("banner", {
              actor: impersonation.actorName,
              target: impersonation.targetName,
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("bannerDetail", {
              actorEmail: impersonation.actorEmail,
              targetEmail: impersonation.targetEmail,
            })}{" "}
            · {t("mode", { mode: t(`modes.${modeLabel}`) })} ·{" "}
            {t("expires", { time: formattedExpiry })}
          </p>
        </div>
      </div>
      <EndImpersonationButton sessionId={impersonation.sessionId} />
    </div>
  );
}
