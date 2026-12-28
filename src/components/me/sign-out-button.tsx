"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut01Icon } from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/auth-client";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const t = useTranslations("me.hub");
  const tCommon = useTranslations("common");
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      toast.error(t("signOutError"));
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      className={cn("h-11 w-full sm:w-auto", className)}
      disabled={pending}
      onClick={() => void handleSignOut()}
    >
      {pending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <LogOut01Icon data-icon="inline-start" />
      )}
      {pending ? t("signingOut") : tCommon("signOut")}
    </Button>
  );
}
