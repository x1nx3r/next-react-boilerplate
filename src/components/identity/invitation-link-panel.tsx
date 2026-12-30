"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, Copy01Icon } from "@x1nx3r/altics-react-icons";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { Input } from "@/components/ui/input";

export function InvitationLinkPanel({
  url,
  expiresAt,
}: {
  url: string;
  expiresAt: string;
}) {
  const t = useTranslations("users.invitation");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const copied = copiedUrl === url;
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const formattedExpiry = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeStyle: "short", timeZone: APP_TIME_ZONE },
  ).format(new Date(expiresAt));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      toast.success(tCommon("copied"));
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(
        () => setCopiedUrl((current) => (current === url ? null : current)),
        2000,
      );
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Input
          readOnly
          value={url}
          aria-label={t("linkLabel")}
          className="font-mono text-xs"
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={copyLink}
          aria-label={copied ? tCommon("copied") : tCommon("copy")}
          title={copied ? tCommon("copied") : tCommon("copy")}
        >
          {copied ? <CheckIcon /> : <Copy01Icon />}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("expiresAt", { date: formattedExpiry })}
      </p>
      <p className="text-xs text-muted-foreground">{t("copyOnce")}</p>
    </div>
  );
}
