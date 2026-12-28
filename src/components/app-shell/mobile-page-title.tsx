"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { resolveBreadcrumbModel } from "./breadcrumb-model";

export function MobilePageTitle() {
  const pathname = usePathname();
  const tNav = useTranslations("nav");
  const model = resolveBreadcrumbModel(pathname);
  const title = tNav(model.itemKey);

  return (
    <span
      className="min-w-0 flex-1 truncate text-sm font-medium text-foreground md:hidden"
      title={title}
    >
      {title}
    </span>
  );
}
