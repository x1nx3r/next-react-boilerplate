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

export type AuditFilterValues = {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  from: string;
  to: string;
};

export function AuditFilters({
  initial,
  users,
}: {
  initial: AuditFilterValues;
  users: { id: string; name: string; email: string }[];
}) {
  const t = useTranslations("audit.filters");
  const router = useRouter();
  const pathname = usePathname();
  const [actorUserId, setActorUserId] = useState(initial.actorUserId || "all");
  const [action, setAction] = useState(initial.action);
  const [entityType, setEntityType] = useState(initial.entityType);
  const [entityId, setEntityId] = useState(initial.entityId);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (actorUserId !== "all") params.set("actorUserId", actorUserId);
    if (action.trim()) params.set("action", action.trim());
    if (entityType.trim()) params.set("entityType", entityType.trim());
    if (entityId.trim()) params.set("entityId", entityId.trim());
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const query = params.toString();
    router.push((query ? `${pathname}?${query}` : pathname) as Route);
  }

  function clear() {
    setActorUserId("all");
    setAction("");
    setEntityType("");
    setEntityId("");
    setFrom("");
    setTo("");
    router.push(pathname as Route);
  }

  return (
    <form
      onSubmit={apply}
      className="flex flex-col gap-3 rounded-lg border border-border p-4 lg:flex-row lg:flex-wrap lg:items-end"
    >
      <div className="flex flex-col gap-1.5 lg:w-56">
        <Label htmlFor="audit-actor">{t("actor")}</Label>
        {users.length > 0 ? (
          <Select value={actorUserId} onValueChange={setActorUserId}>
            <SelectTrigger id="audit-actor" className="w-full">
              <SelectValue placeholder={t("allActors")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allActors")}</SelectItem>
              {users.map((user) => (
                <SelectItem key={user.id} value={user.id}>
                  {user.name} · {user.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Input
            id="audit-actor"
            value={actorUserId === "all" ? "" : actorUserId}
            onChange={(event) =>
              setActorUserId(event.target.value.trim() || "all")
            }
            placeholder={t("allActors")}
            maxLength={64}
          />
        )}
      </div>
      <div className="flex flex-col gap-1.5 lg:w-48">
        <Label htmlFor="audit-action">{t("action")}</Label>
        <Input
          id="audit-action"
          value={action}
          onChange={(event) => setAction(event.target.value)}
          placeholder={t("actionPlaceholder")}
          maxLength={120}
        />
      </div>
      <div className="flex flex-col gap-1.5 lg:w-40">
        <Label htmlFor="audit-entity-type">{t("entityType")}</Label>
        <Input
          id="audit-entity-type"
          value={entityType}
          onChange={(event) => setEntityType(event.target.value)}
          placeholder={t("entityTypePlaceholder")}
          maxLength={120}
        />
      </div>
      <div className="flex flex-col gap-1.5 lg:w-40">
        <Label htmlFor="audit-entity-id">{t("entityId")}</Label>
        <Input
          id="audit-entity-id"
          value={entityId}
          onChange={(event) => setEntityId(event.target.value)}
          placeholder={t("entityIdPlaceholder")}
          maxLength={120}
        />
      </div>
      <div className="flex flex-col gap-1.5 lg:w-40">
        <Label htmlFor="audit-from">{t("from")}</Label>
        <Input
          id="audit-from"
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5 lg:w-40">
        <Label htmlFor="audit-to">{t("to")}</Label>
        <Input
          id="audit-to"
          type="date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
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
