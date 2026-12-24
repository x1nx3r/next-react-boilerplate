import Link from "next/link";
import type { Route } from "next";
import { getTranslations } from "next-intl/server";
import { AppLogo } from "@/components/app-shell/app-logo";
import { LocaleSwitcher } from "@/components/app-shell/locale-switcher";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { Button } from "@/components/ui/button";
export default async function CareersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = await getTranslations("careers");
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-6">
          <AppLogo />
          <div className="flex items-center gap-1">
            <LocaleSwitcher />
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href={"/login" as Route}>{t("signIn")}</Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-10">
        {children}
      </main>
    </div>
  );
}
