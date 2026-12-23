"use server";
import { revalidatePath } from "next/cache";
import { permissionActionClient } from "@/lib/safe-action";

/** Permission-gated refresh for the identity admin user list. */
export const refreshIdentityUsersAction = permissionActionClient(
  "hris.identity.user.read",
).action(async () => {
  revalidatePath("/admin/users");
  return { ok: true };
});
