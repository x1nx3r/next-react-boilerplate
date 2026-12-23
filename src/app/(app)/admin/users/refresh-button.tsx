"use client";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { refreshIdentityUsersAction } from "@/lib/identity/actions";

export function RefreshUsersButton() {
  const t = useTranslations("users.actions");
  const { execute, isPending } = useAction(refreshIdentityUsersAction);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => execute()}
    >
      {t("refresh")}
    </Button>
  );
}
