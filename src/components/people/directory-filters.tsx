"use client";
import { useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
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
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import { buildPeopleHref } from "@/lib/people/ui-helpers";

export type DirectoryFilterValues = {
  q: string;
  orgUnitId: string;
  status: string;
};

export type DirectoryOrgUnitFilterOption = {
  id: string;
  name: string;
  code: string;
};

export function DirectoryFilters({
  initial,
  orgUnits,
}: {
  initial: DirectoryFilterValues;
  orgUnits: DirectoryOrgUnitFilterOption[];
}) {
  const t = useTranslations("people.directory");
  const tStatuses = useTranslations("people.statuses");
  const router = useRouter();
  const [search, setSearch] = useState(initial.q);
  const [orgUnitId, setOrgUnitId] = useState(initial.orgUnitId || "none");
  const [status, setStatus] = useState(initial.status || "all");
  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(
      buildPeopleHref({
        q: search,
        orgUnitId: orgUnitId === "none" ? "" : orgUnitId,
        status: status === "all" ? "" : status,
      }) as Route,
    );
  }
  function clear() {
    setSearch("");
    setOrgUnitId("none");
    setStatus("all");
    router.push("/people" as Route);
  }
  return (
    <form
      onSubmit={apply}
      className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:flex-wrap sm:items-end"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label htmlFor="people-search">{t("searchLabel")}</Label>
        <Input
          id="people-search"
          name="q"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchPlaceholder")}
          maxLength={120}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="people-org-unit">{t("orgUnit")}</Label>
        <Select value={orgUnitId} onValueChange={setOrgUnitId}>
          <SelectTrigger id="people-org-unit" className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("allOrgUnits")}</SelectItem>
            {orgUnits.map((unit) => (
              <SelectItem key={unit.id} value={unit.id}>
                {unit.code} · {unit.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="people-status">{t("status")}</Label>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger id="people-status" className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("allStatuses")}</SelectItem>
            {EMPLOYMENT_STATUS_VALUES.map((value) => (
              <SelectItem key={value} value={value}>
                {tStatuses(value)}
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
