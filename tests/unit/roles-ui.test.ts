import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
function read(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}

describe("role editor pages", () => {
  it("uses dedicated create and edit pages instead of the legacy modal", () => {
    expect(
      existsSync(
        path.join(root, "src/components/identity/role-form-dialog.tsx"),
      ),
    ).toBe(false);
    const list = read("src/app/(app)/admin/roles/page.tsx");
    expect(list).toContain("/admin/roles/new");
    expect(list).toContain("/edit");
    expect(list).not.toContain("RoleFormDialog");

    const detail = read("src/app/(app)/admin/roles/[id]/page.tsx");
    expect(detail).toContain("/edit");
    expect(detail).not.toContain("RoleFormDialog");

    const createPage = read("src/app/(app)/admin/roles/new/page.tsx");
    expect(createPage).toContain("hris.identity.role.manage");
    expect(createPage).toContain("hris.identity.permission.read");
    expect(createPage).toContain('<RoleForm mode="create"');

    const editPage = read("src/app/(app)/admin/roles/[id]/edit/page.tsx");
    expect(editPage).toContain("hris.identity.role.manage");
    expect(editPage).toContain("getIdentityRole");
    expect(editPage).toContain("<RoleForm");

    const form = read("src/components/identity/role-form.tsx");
    expect(form).not.toContain("DialogContent");
    expect(form).toContain("FormPageActions");
    expect(form).toContain("form.selectModule");
  });

  it("keeps the six-control position dialog in wide sections", () => {
    const position = read("src/components/organization/position-dialog.tsx");
    expect(position).toContain("sm:max-w-2xl");
    expect(position).toContain("sections.details");
    expect(position).toContain("sections.classification");
  });
});
