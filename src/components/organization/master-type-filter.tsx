"use client";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildOrganizationHref } from "./helpers";
import { MASTER_TYPE_VALUES } from "./schemas";
import type { MasterTypeValue } from "./types";

export function MasterTypeFilter({ value }: { value: MasterTypeValue }) {
  const router = useRouter();
  const t = useTranslations("organization.masters");
  const tEnums = useTranslations("organization.enums");
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="master-type-filter">{t("typeFilter")}</Label>
      <Select
        value={value}
        onValueChange={(next) =>
          router.push(
            buildOrganizationHref("masters", next as MasterTypeValue) as Route,
          )
        }
      >
        <SelectTrigger id="master-type-filter" className="w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MASTER_TYPE_VALUES.map((type) => (
            <SelectItem key={type} value={type}>
              {tEnums(`masterTypes.${type}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
