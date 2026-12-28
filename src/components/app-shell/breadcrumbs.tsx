"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import { useTranslations } from "next-intl";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  resolveBreadcrumbGroupHref,
  resolveBreadcrumbModel,
} from "./breadcrumb-model";

export function Breadcrumbs({
  permissions = [],
}: {
  permissions?: readonly string[];
}) {
  const pathname = usePathname();
  const tNav = useTranslations("nav");
  const model = resolveBreadcrumbModel(pathname);
  const groupHref = model.groupKey
    ? resolveBreadcrumbGroupHref(model.groupKey, permissions)
    : null;

  if (model.itemKey === "dashboard" && !model.groupKey) {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{tNav("dashboard")}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/dashboard">{tNav("dashboard")}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {model.groupKey ? (
          <Fragment>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              {groupHref ? (
                <BreadcrumbLink asChild>
                  <Link href={groupHref as Route}>{tNav(model.groupKey)}</Link>
                </BreadcrumbLink>
              ) : (
                <span className="text-muted-foreground">
                  {tNav(model.groupKey)}
                </span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ) : null}
        <Fragment>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            {model.exact ? (
              <BreadcrumbPage>{tNav(model.itemKey)}</BreadcrumbPage>
            ) : (
              <BreadcrumbLink asChild>
                <Link href={model.href as Route}>{tNav(model.itemKey)}</Link>
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        </Fragment>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
