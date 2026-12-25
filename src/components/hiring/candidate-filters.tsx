"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FilterFunnel01Icon,
  RefreshCcw01Icon,
} from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildHiringHref } from "./helpers";
import type { TranslateFn } from "./types";

const ALL_VALUE = "__all__";

export function CandidateFilters({
  initial,
  vacancies,
  sources,
  stages,
}: {
  initial: {
    vacancyId?: string;
    stage?: string;
    source?: string;
    from?: string;
    to?: string;
  };
  vacancies: Array<{ id: string; title: string }>;
  sources: string[];
  stages: string[];
}) {
  const router = useRouter();
  const t = useTranslations(
    "hiring.candidates.filters",
  ) as unknown as TranslateFn;
  const [vacancyId, setVacancyId] = useState(initial.vacancyId ?? "");
  const [stage, setStage] = useState(initial.stage ?? "");
  const [source, setSource] = useState(initial.source ?? "");
  const [from, setFrom] = useState(initial.from ?? "");
  const [to, setTo] = useState(initial.to ?? "");
  function submit() {
    router.push(
      buildHiringHref("/hiring/candidates", {
        vacancyId,
        stage,
        source,
        from,
        to,
      }) as never,
    );
  }
  function reset() {
    setVacancyId("");
    setStage("");
    setSource("");
    setFrom("");
    setTo("");
    router.push("/hiring/candidates" as never);
  }
  return (
    <form
      className="flex flex-col gap-4 rounded-lg border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field>
          <FieldLabel htmlFor="candidate-filter-vacancy">
            {t("vacancy")}
          </FieldLabel>
          <Select
            value={vacancyId || ALL_VALUE}
            onValueChange={(value) =>
              setVacancyId(value === ALL_VALUE ? "" : value)
            }
          >
            <SelectTrigger id="candidate-filter-vacancy" className="w-full">
              <SelectValue placeholder={t("allVacancies")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>{t("allVacancies")}</SelectItem>
              {vacancies.map((vacancy) => (
                <SelectItem key={vacancy.id} value={vacancy.id}>
                  {vacancy.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="candidate-filter-stage">{t("stage")}</FieldLabel>
          <Select
            value={stage || ALL_VALUE}
            onValueChange={(value) =>
              setStage(value === ALL_VALUE ? "" : value)
            }
          >
            <SelectTrigger id="candidate-filter-stage" className="w-full">
              <SelectValue placeholder={t("allStages")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>{t("allStages")}</SelectItem>
              {stages.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="candidate-filter-source">
            {t("source")}
          </FieldLabel>
          <Select
            value={source || ALL_VALUE}
            onValueChange={(value) =>
              setSource(value === ALL_VALUE ? "" : value)
            }
          >
            <SelectTrigger id="candidate-filter-source" className="w-full">
              <SelectValue placeholder={t("allSources")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>{t("allSources")}</SelectItem>
              {sources.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="candidate-filter-from">{t("from")}</FieldLabel>
          <Input
            id="candidate-filter-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="candidate-filter-to">{t("to")}</FieldLabel>
          <Input
            id="candidate-filter-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          <FilterFunnel01Icon />
          {t("apply")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          <RefreshCcw01Icon />
          {t("reset")}
        </Button>
      </div>
    </form>
  );
}
