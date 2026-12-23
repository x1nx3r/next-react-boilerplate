"use client";

import { useState } from "react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { FilterFunnel01Icon as Filter } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type UserFilterValues = {
  search: string;
  status: string;
  accountType: string;
};

export function UserFilters({ initial }: { initial: UserFilterValues }) {
  const t = useTranslations("users.filters");
  const tStatuses = useTranslations("enums.userStatuses");
  const tAccountTypes = useTranslations("enums.accountTypes");
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState(initial.search);
  const [status, setStatus] = useState(initial.status || "all");
  const [accountType, setAccountType] = useState(initial.accountType || "all");

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    const trimmed = search.trim();
    if (trimmed) params.set("search", trimmed);
    if (status !== "all") params.set("status", status);
    if (accountType !== "all") params.set("accountType", accountType);
    const query = params.toString();
    router.push((query ? `${pathname}?${query}` : pathname) as Route);
  }

  function clear() {
    setSearch("");
    setStatus("all");
    setAccountType("all");
    router.push(pathname as Route);
  }

  return (
    <form
      onSubmit={apply}
      className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:flex-wrap sm:items-end"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label htmlFor="user-search">{t("searchLabel")}</Label>
        <Input
          id="user-search"
          name="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("search")}
          maxLength={120}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="user-status">{t("status")}</Label>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger id="user-status" className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("allStatuses")}</SelectItem>
            {(
              ["PENDING_ACTIVATION", "ACTIVE", "SUSPENDED", "REVOKED"] as const
            ).map((value) => (
              <SelectItem key={value} value={value}>
                {tStatuses(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="user-account-type">{t("accountType")}</Label>
        <Select value={accountType} onValueChange={setAccountType}>
          <SelectTrigger id="user-account-type" className="w-full sm:w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("allAccountTypes")}</SelectItem>
            {(
              [
                "PLATFORM_ADMIN",
                "TENANT_ADMIN",
                "HRD",
                "PAYROLL",
                "RECRUITER",
                "HIRING_MANAGER",
                "MANAGER",
                "EMPLOYEE",
                "FINANCE",
                "ATTENDANCE_ADMIN",
                "AUDITOR",
                "CANDIDATE",
              ] as const
            ).map((value) => (
              <SelectItem key={value} value={value}>
                {tAccountTypes(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm">
          <Filter />
          {t("apply")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={clear}>
          {t("clear")}
        </Button>
      </div>
    </form>
  );
}
