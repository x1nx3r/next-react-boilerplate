"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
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
import { Switch } from "@/components/ui/switch";
import {
  createSalaryComponentAction,
  updateSalaryComponentAction,
} from "@/lib/payroll/ui-actions";
import {
  generateClientRequestId,
  resolvePayrollActionError,
  translatePayrollFieldError,
} from "./helpers";
import {
  BPJS_CATEGORY_FORM_VALUES,
  SALARY_COMPONENT_TYPE_VALUES,
  salaryComponentFormSchema,
  type BpjsCategoryFormValue,
  type SalaryComponentFormValues,
  type SalaryComponentTypeFormValue,
} from "./schemas";
import type { SalaryComponentView } from "./types";

type Translate = (key: string) => string;

function defaultsFor(
  mode: "create" | "edit",
  component?: SalaryComponentView,
): SalaryComponentFormValues {
  if (mode === "edit" && component) {
    return {
      code: component.code,
      name: component.name,
      type: component.type,
      taxable: component.taxable,
      defaultAmount: component.defaultAmount ?? "",
      bpjsCategory:
        component.bpjsCategory === "KESEHATAN" ||
        component.bpjsCategory === "JHT" ||
        component.bpjsCategory === "JP"
          ? component.bpjsCategory
          : "NONE",
      pph21Flag: component.pph21Flag,
      clientRequestId: generateClientRequestId(),
    };
  }
  return {
    code: "",
    name: "",
    type: "EARNING",
    taxable: true,
    defaultAmount: "",
    bpjsCategory: "NONE",
    pph21Flag: false,
    clientRequestId: generateClientRequestId(),
  };
}

export function SalaryComponentDialog({
  mode,
  component,
  triggerVariant = "default",
}: {
  mode: "create" | "edit";
  component?: SalaryComponentView;
  triggerVariant?: "default" | "outline";
}) {
  const router = useRouter();
  const t = useTranslations("payroll.components");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SalaryComponentFormValues>({
    resolver: zodResolver(salaryComponentFormSchema),
    defaultValues: defaultsFor(mode, component),
  });
  const type = useWatch({ control: form.control, name: "type" });
  const taxable = useWatch({ control: form.control, name: "taxable" });
  const bpjsCategory = useWatch({
    control: form.control,
    name: "bpjsCategory",
  });
  const pph21Flag = useWatch({ control: form.control, name: "pph21Flag" });

  useEffect(() => {
    if (open) {
      form.reset(defaultsFor(mode, component));
    }
    // Reset only when the dialog opens or the edited record changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, component?.id, form]);

  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );

  const createHook = useAction(createSalaryComponentAction, {
    onSuccess: () => {
      toast.success(t("messages.created"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateSalaryComponentAction, {
    onSuccess: () => {
      toast.success(t("messages.updated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
      ),
  });
  const pending = createHook.isPending || updateHook.isPending;

  function handleTypeChange(value: string) {
    const nextType = value as SalaryComponentTypeFormValue;
    form.setValue("type", nextType, { shouldValidate: true });
    if (nextType === "EARNING") {
      form.setValue("bpjsCategory", "NONE");
      form.setValue("pph21Flag", false);
    }
    if (nextType === "EMPLOYER_COST") {
      form.setValue("pph21Flag", false);
    }
  }

  function onSubmit(values: SalaryComponentFormValues) {
    setFormError(null);
    if (mode === "edit" && component) {
      updateHook.execute({ ...values, componentId: component.id });
      return;
    }
    createHook.execute(values);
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
        <Button
          type="button"
          variant={mode === "create" ? triggerVariant : "outline"}
          size="sm"
        >
          {mode === "create" ? <PlusIcon /> : <Edit01Icon />}
          {mode === "create" ? t("new") : tAll("common.edit")}
        </Button>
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
              <FormSection title={t("sections.component")}>
                <input type="hidden" {...form.register("clientRequestId")} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.code}>
                    <FieldLabel htmlFor="salary-component-code">
                      {t("fields.code")}
                    </FieldLabel>
                    <Input
                      id="salary-component-code"
                      className="font-mono uppercase read-only:bg-muted/50"
                      readOnly={mode === "edit"}
                      autoComplete="off"
                      aria-invalid={!!form.formState.errors.code}
                      {...form.register("code")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("fields.codeHint")}
                    </p>
                    <FieldError>
                      {fieldError(form.formState.errors.code?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.name}>
                    <FieldLabel htmlFor="salary-component-name">
                      {t("fields.name")}
                    </FieldLabel>
                    <Input
                      id="salary-component-name"
                      autoComplete="off"
                      aria-invalid={!!form.formState.errors.name}
                      {...form.register("name")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.name?.message)}
                    </FieldError>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.type}>
                    <FieldLabel htmlFor="salary-component-type">
                      {t("fields.type")}
                    </FieldLabel>
                    <Select value={type} onValueChange={handleTypeChange}>
                      <SelectTrigger
                        id="salary-component-type"
                        className="w-full"
                        aria-invalid={!!form.formState.errors.type}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SALARY_COMPONENT_TYPE_VALUES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {t(`types.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(form.formState.errors.type?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.defaultAmount}>
                    <FieldLabel htmlFor="salary-component-default-amount">
                      {t("fields.defaultAmount")}
                    </FieldLabel>
                    <Input
                      id="salary-component-default-amount"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      aria-invalid={!!form.formState.errors.defaultAmount}
                      {...form.register("defaultAmount")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("fields.defaultAmountHint")}
                    </p>
                    <FieldError>
                      {fieldError(form.formState.errors.defaultAmount?.message)}
                    </FieldError>
                  </Field>
                </div>
              </FormSection>
              <FormSection title={t("sections.tax")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.bpjsCategory}>
                    <FieldLabel htmlFor="salary-component-bpjs">
                      {t("fields.bpjsCategory")}
                    </FieldLabel>
                    <Select
                      value={bpjsCategory}
                      onValueChange={(value) =>
                        form.setValue(
                          "bpjsCategory",
                          value as BpjsCategoryFormValue,
                          { shouldValidate: true },
                        )
                      }
                      disabled={type === "EARNING"}
                    >
                      <SelectTrigger
                        id="salary-component-bpjs"
                        className="w-full"
                        aria-invalid={!!form.formState.errors.bpjsCategory}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BPJS_CATEGORY_FORM_VALUES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {value === "NONE"
                              ? t("fields.bpjsCategoryNone")
                              : t(`bpjsCategories.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {t("fields.bpjsCategoryHint")}
                    </p>
                    <FieldError>
                      {fieldError(form.formState.errors.bpjsCategory?.message)}
                    </FieldError>
                  </Field>
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                      <div className="flex flex-col gap-1">
                        <FieldLabel htmlFor="salary-component-taxable">
                          {t("fields.taxable")}
                        </FieldLabel>
                        <p className="text-xs text-muted-foreground">
                          {t("fields.taxableHint")}
                        </p>
                      </div>
                      <Switch
                        id="salary-component-taxable"
                        checked={taxable}
                        onCheckedChange={(checked) =>
                          form.setValue("taxable", checked, {
                            shouldValidate: true,
                          })
                        }
                      />
                    </div>
                    <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                      <div className="flex flex-col gap-1">
                        <FieldLabel htmlFor="salary-component-pph21">
                          {t("fields.pph21Flag")}
                        </FieldLabel>
                        <p className="text-xs text-muted-foreground">
                          {t("fields.pph21FlagHint")}
                        </p>
                      </div>
                      <Switch
                        id="salary-component-pph21"
                        checked={pph21Flag}
                        disabled={type !== "DEDUCTION"}
                        onCheckedChange={(checked) =>
                          form.setValue("pph21Flag", checked, {
                            shouldValidate: true,
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
              </FormSection>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => setOpen(false)}
              >
                {tAll("common.cancel")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Spinner /> : null}
                {mode === "create"
                  ? t("actions.submitCreate")
                  : t("actions.submitSave")}
              </Button>
            </DialogFooter>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
