import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";

import { APP_NAME } from "@/config/app";

export function AppLogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-border/70 bg-background shadow-xs dark:bg-foreground",
        className,
      )}
      aria-hidden
    >
      <Image
        src="/stc-logo.png"
        alt=""
        width={32}
        height={32}
        className="size-full object-contain p-0.5"
      />
    </span>
  );
}

export function AppLogo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2.5", className)}
      aria-label={APP_NAME}
    >
      <AppLogoMark />
      <span className="truncate text-sm font-semibold tracking-tight">
        {APP_NAME}
      </span>
    </Link>
  );
}
