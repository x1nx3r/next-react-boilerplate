"use client";

import { useState } from "react";
import { Key01Icon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { InvitationLinkDialog } from "./invitation-link-dialog";
import type { InvitationTarget } from "./types";

export function EmployeeInvitationButton({ user }: { user: InvitationTarget }) {
  const t = useTranslations("users.invitation");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Key01Icon />
        {t("action")}
      </Button>
      <InvitationLinkDialog user={user} open={open} onOpenChange={setOpen} />
    </>
  );
}
