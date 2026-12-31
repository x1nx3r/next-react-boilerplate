import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { ModuleCard } from "@/components/modules/module-card";
import { filterHubSections } from "@/config/navigation";
import { requireActor } from "@/lib/identity/actor";

export default async function ModulesPage() {
  const actor = await requireActor();
  const [t, tNav] = await Promise.all([
    getTranslations("modules"),
    getTranslations("nav"),
  ]);
  const translateModules = t as unknown as (key: string) => string;
  const translateNav = tNav as unknown as (key: string) => string;
  const sections = filterHubSections({ permissions: [...actor.permissions] });
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t("title")} description={t("description")} />
      {sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        sections.map((section) => (
          <section key={section.key} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-medium tracking-tight">
                {translateModules(`sections.${section.key}`)}
              </h2>
              <p className="text-sm text-muted-foreground">
                {translateModules(`sectionDescriptions.${section.key}`)}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {section.items.map((item) => (
                <ModuleCard
                  key={item.href}
                  href={item.href}
                  icon={item.icon}
                  title={translateNav(item.titleKey)}
                  description={translateModules(`cards.${item.titleKey}`)}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
