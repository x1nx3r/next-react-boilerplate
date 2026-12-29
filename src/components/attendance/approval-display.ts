export type ApprovalUserIdentity = {
  id: string;
  name: string;
  email: string;
};

export type ApprovalEmployeeIdentity = {
  id: string;
  employeeCode: string;
  person: {
    legalName: string;
    preferredName?: string | null;
  };
};

export type ApprovalDisplayDirectory = {
  users: Map<string, string>;
  employees: Map<string, string>;
};

function clean(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export function formatApprovalUserLabel(user: ApprovalUserIdentity): string {
  const name = clean(user.name);
  const email = clean(user.email);
  if (name && email) return `${name} (${email})`;
  return name || email || "—";
}

export function formatApprovalEmployeeLabel(
  employee: ApprovalEmployeeIdentity,
): string {
  const name =
    clean(employee.person.preferredName) ||
    clean(employee.person.legalName) ||
    clean(employee.employeeCode);
  const code = clean(employee.employeeCode);
  if (name && code && name !== code) return `${name} (${code})`;
  return name || code || "—";
}

export function buildApprovalDisplayDirectory(
  users: readonly ApprovalUserIdentity[],
  employees: readonly ApprovalEmployeeIdentity[],
): ApprovalDisplayDirectory {
  return {
    users: new Map(
      users.map((user) => [user.id, formatApprovalUserLabel(user)]),
    ),
    employees: new Map(
      employees.map((employee) => [
        employee.id,
        formatApprovalEmployeeLabel(employee),
      ]),
    ),
  };
}
