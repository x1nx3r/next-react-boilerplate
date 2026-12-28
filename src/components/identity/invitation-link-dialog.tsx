"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Key01Icon, RefreshCcw01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { createUserInvitationAction } from "@/lib/identity/actions";
import { InvitationLinkPanel } from "./invitation-link-panel";
import type { InvitationTarget } from "./types";

export function InvitationLinkDialog({
  user,
  open,
  onOpenChange,
}: {
  user: InvitationTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users.invitation");
  const tAll = useTranslations();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { execute, isPending } = useAction(createUserInvitationAction, {
    onSuccess: ({ data }) => {
      if (!data) return;
      setUrl(data.url);
      setExpiresAt(data.expiresAt);
      setFormError(null);
      toast.success(
        data.regenerated ? t("toastRegenerated") : t("toastGenerated"),
      );
      router.refresh();
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });

  function handleOpenChange(next: boolean) {
    if (!next) {
      setUrl(null);
      setExpiresAt(null);
      setFormError(null);
    }
    onOpenChange(next);
  }

  function generate() {
    setFormError(null);
    execute({ userId: user.id });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description", { name: user.name, email: user.email })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {user.hasPassword ? t("hasPassword") : t("noPassword")}
          </p>
          <FormAlert message={formError} />
          {url && expiresAt ? (
            <InvitationLinkPanel url={url} expiresAt={expiresAt} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("generateHint")}</p>
          )}
        </div>
        <DialogFooter>
          {url ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={generate}
                disabled={isPending}
              >
                {isPending ? <Spinner /> : <RefreshCcw01Icon />}
                {t("regenerate")}
              </Button>
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                disabled={isPending}
              >
                {t("done")}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isPending}
              >
                {tAll("common.cancel")}
              </Button>
              <Button type="button" onClick={generate} disabled={isPending}>
                {isPending ? (
                  <Spinner />
                ) : user.hasActiveInvitation ? (
                  <RefreshCcw01Icon />
                ) : (
                  <Key01Icon />
                )}
                {user.hasActiveInvitation ? t("regenerate") : t("generate")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
