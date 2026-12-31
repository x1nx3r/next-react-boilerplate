"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection, FormSectionGrid } from "@/components/common/form-section";
import { DialogErrorBoundary } from "./dialog-error-boundary";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  createPositionAction,
  updatePositionAction,
} from "@/lib/people/ui-org-actions";
import { translateOrganizationFieldError } from "./helpers";
import {
  POSITION_STATUS_VALUES,
  positionFormSchema,
  resolveOrganizationActionError,
  type PositionFormValues,
} from "./schemas";
import type { FlatOption, MasterValueOption, PositionRowView } from "./types";

type Translate = (key: string) => string;

const TEXT_FIELDS = [
  ["jobFamilyId", "jobFamily"],
  ["levelId", "level"],
  ["gradeId", "grade"],
] as const;

export function PositionDialog({
  mode,
  position,
  orgUnits,
  jobFamilies,
  levels,
  grades,
}: {
  mode: "create" | "edit";
  position?: PositionRowView;
  orgUnits: FlatOption[];
  jobFamilies: MasterValueOption[];
  levels: MasterValueOption[];
  grades: MasterValueOption[];
}) {
  const router = useRouter();
  const t = useTranslations("organization.positions");
  const tOrg = useTranslations("organization");
  const tEnums = useTranslations("organization.enums");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<PositionFormValues>({
    resolver: zodResolver(positionFormSchema),
    defaultValues:
      mode === "edit" && position
        ? {
            title: position.title,
            orgUnitId: position.orgUnitId,
            jobFamilyId: position.jobFamilyId,
            levelId: position.levelId,
            gradeId: position.gradeId,
            status: position.status,
          }
        : {
            title: "",
            orgUnitId: null,
            jobFamilyId: null,
            levelId: null,
            gradeId: null,
            status: "ACTIVE",
          },
  });
  const status = useWatch({ control: form.control, name: "status" });
  const selectedJobFamilyId = useWatch({
    control: form.control,
    name: "jobFamilyId",
  });
  const selectedLevelId = useWatch({ control: form.control, name: "levelId" });
  const selectedGradeId = useWatch({ control: form.control, name: "gradeId" });
  const selectedOrgUnitId = useWatch({
    control: form.control,
    name: "orgUnitId",
  });
  const fieldError = (message?: string) =>
    translateOrganizationFieldError(
      message,
      tValidation as unknown as Translate,
      tOrg as unknown as Translate,
    );

  const createHook = useAction(createPositionAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.positionCreated"));
      form.reset({
        title: "",
        orgUnitId: null,
        jobFamilyId: null,
        levelId: null,
        gradeId: null,
        status: "ACTIVE",
      });
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveOrganizationActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updatePositionAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.positionUpdated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveOrganizationActionError(error.serverError),
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;

  function onSubmit(values: PositionFormValues) {
    setFormError(null);
    if (mode === "edit" && position) {
      updateHook.execute({ positionId: position.positionId, ...values });
      return;
    }
    createHook.execute(values);
  }

  const optionsByField: Record<
    (typeof TEXT_FIELDS)[number][0],
    MasterValueOption[]
  > = {
    jobFamilyId: jobFamilies,
    levelId: levels,
    gradeId: grades,
  };

  const selectedByField: Record<
    (typeof TEXT_FIELDS)[number][0],
    string | null
  > = {
    jobFamilyId: selectedJobFamilyId,
    levelId: selectedLevelId,
    gradeId: selectedGradeId,
  };

  function renderMasterSelect(field: (typeof TEXT_FIELDS)[number][0]) {
    const selected = selectedByField[field];
    return (
      <Select
        value={selected ?? "none"}
        onValueChange={(value) =>
          form.setValue(field, value === "none" ? null : value, {
            shouldValidate: true,
          })
        }
      >
        <SelectTrigger
          id={`position-${mode}-${field}`}
          className="w-full"
          aria-invalid={!!form.formState.errors[field]}
        >
          <SelectValue placeholder={t("noneOption")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{t("noneOption")}</SelectItem>
          {optionsByField[field].map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name} ({option.code})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm">
            <PlusIcon />
            {t("create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>
              {mode === "create" ? t("createTitle") : t("editTitle")}
            </DialogTitle>
            <DialogDescription>
              {mode === "create"
                ? t("createDescription")
                : t("editDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("sections.details")}>
                <FormSectionGrid>
                  <Field data-invalid={!!form.formState.errors.title}>
                    <FieldLabel htmlFor={`position-${mode}-title`}>
                      {t("title")}
                    </FieldLabel>
                    <Input
                      id={`position-${mode}-title`}
                      aria-invalid={!!form.formState.errors.title}
                      {...form.register("title")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.title?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.status}>
                    <FieldLabel htmlFor={`position-${mode}-status`}>
                      {t("status")}
                    </FieldLabel>
                    <Select
                      value={status}
                      onValueChange={(value) =>
                        form.setValue(
                          "status",
                          value as PositionFormValues["status"],
                          { shouldValidate: true },
                        )
                      }
                    >
                      <SelectTrigger
                        id={`position-${mode}-status`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {POSITION_STATUS_VALUES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {tEnums(`statuses.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(form.formState.errors.status?.message)}
                    </FieldError>
                  </Field>
                  <Field
                    data-invalid={!!form.formState.errors.orgUnitId}
                    className="sm:col-span-2"
                  >
                    <FieldLabel htmlFor={`position-${mode}-orgUnitId`}>
                      {t("orgUnit")}
                    </FieldLabel>
                    <Select
                      value={selectedOrgUnitId ?? "none"}
                      onValueChange={(value) =>
                        form.setValue(
                          "orgUnitId",
                          value === "none" ? null : value,
                          {
                            shouldValidate: true,
                          },
                        )
                      }
                    >
                      <SelectTrigger
                        id={`position-${mode}-orgUnitId`}
                        className="w-full"
                      >
                        <SelectValue placeholder={t("noneOption")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t("noneOption")}</SelectItem>
                        {orgUnits.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.depth > 0
                              ? `${"— ".repeat(option.depth)}${option.label}`
                              : option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(form.formState.errors.orgUnitId?.message)}
                    </FieldError>
                  </Field>
                </FormSectionGrid>
              </FormSection>
              <FormSection title={t("sections.classification")}>
                <FormSectionGrid className="sm:grid-cols-3">
                  {TEXT_FIELDS.map(([field, labelKey]) => (
                    <Field
                      key={field}
                      data-invalid={!!form.formState.errors[field]}
                    >
                      <FieldLabel htmlFor={`position-${mode}-${field}`}>
                        {t(labelKey)}
                      </FieldLabel>
                      {renderMasterSelect(field)}
                      <FieldError>
                        {fieldError(form.formState.errors[field]?.message)}
                      </FieldError>
                    </Field>
                  ))}
                </FormSectionGrid>
              </FormSection>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={isPending}
            >
              {isPending ? <Spinner /> : null}
              {mode === "create" ? t("submitCreate") : t("submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
