import { displayFieldValue, isMaskedField } from "@/lib/people/ui-helpers";
import { MaskedValue } from "./masked-value";

export function ProfileField({
  label,
  field,
  value,
  maskedFields,
}: {
  label: string;
  field: string;
  value: unknown;
  maskedFields?: readonly string[];
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">
        {isMaskedField(maskedFields, field) ? (
          <MaskedValue />
        ) : (
          displayFieldValue(value, maskedFields, field)
        )}
      </dd>
    </div>
  );
}
