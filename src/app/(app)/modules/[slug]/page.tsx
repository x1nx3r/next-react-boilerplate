import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { ModuleCard } from "@/components/modules/module-card";
import { filterNavItems, findModuleBySlug } from "@/config/navigation";
import { requireActor } from "@/lib/identity/actor";

export default async function ModuleHubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [actor, { slug }] = await Promise.all([requireActor(), params]);
  const moduleDef = findModuleBySlug(slug);
  if (!moduleDef || moduleDef.hidden) {
    notFound();
  }
  const visibleItems = filterNavItems(moduleDef.items, {
    permissions: [...actor.permissions],
  });
  if (visibleItems.length === 0) {
    redirect("/403");
  }
  const [t, tNav] = await Promise.all([
    getTranslations("modules"),
    getTranslations("nav"),
  ]);
  const translateModules = t as unknown as (key: string) => string;
  const translateNav = tNav as unknown as (key: string) => string;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={translateModules(`sections.${moduleDef.key}`)}
        description={translateModules(`sectionDescriptions.${moduleDef.key}`)}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visibleItems.map((item) => (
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
