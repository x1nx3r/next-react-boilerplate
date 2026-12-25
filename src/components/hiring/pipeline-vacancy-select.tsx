"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TranslateFn } from "./types";

export function PipelineVacancySelect({
  vacancies,
  value,
}: {
  vacancies: Array<{ id: string; title: string; status: string }>;
  value: string;
}) {
  const router = useRouter();
  const t = useTranslations("hiring.pipeline") as unknown as TranslateFn;
  return (
    <Select
      value={value}
      onValueChange={(next) =>
        router.push(
          `/hiring/pipeline?vacancyId=${encodeURIComponent(next)}` as never,
        )
      }
    >
      <SelectTrigger className="w-full max-w-md" aria-label={t("vacancyLabel")}>
        <SelectValue placeholder={t("vacancyPlaceholder")} />
      </SelectTrigger>
      <SelectContent>
        {vacancies.map((vacancy) => (
          <SelectItem key={vacancy.id} value={vacancy.id}>
            {vacancy.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
