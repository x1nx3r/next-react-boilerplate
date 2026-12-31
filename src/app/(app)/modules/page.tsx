import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { ModuleCard } from "@/components/modules/module-card";
import { filterModules } from "@/config/navigation";
import { requireActor } from "@/lib/identity/actor";

export default async function ModulesIndexPage() {
  const actor = await requireActor();
  const [firstModule] = filterModules({
    permissions: [...actor.permissions],
  });
  const [t, tNav] = await Promise.all([
    getTranslations("modules"),
    getTranslations("nav"),
  ]);
  const translateModules = t as unknown as (key: string) => string;
  const translateNav = tNav as unknown as (key: string) => string;
  if (!firstModule) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} description={t("description")} />
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={translateModules(`sections.${firstModule.key}`)}
        description={translateModules(`sectionDescriptions.${firstModule.key}`)}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {firstModule.items.map((item) => (
          <ModuleCard
            key={item.href}
            href={item.href}
            icon={item.icon}
            title={translateNav(item.titleKey)}
            description={translateModules(`cards.${item.titleKey}`)}
          />
        ))}
      </div>
    </div>
  );
}
