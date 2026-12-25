"use server";
import { logUnexpectedError } from "@/lib/platform/logging";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { auth } from "@/lib/auth/auth";
import { ActionError, authActionClient } from "@/lib/safe-action";
import { profileSchema } from "./schema";

function emptyToNull(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export const updateProfileAction = authActionClient
  .inputSchema(profileSchema)
  .action(async ({ parsedInput, ctx }) => {
    const email = parsedInput.email.trim().toLowerCase();
    const existingUser = await prisma.user.findUnique({
      where: { id: ctx.actor.userId },
      select: { email: true, emailVerified: true },
    });
    if (!existingUser) {
      throw new ActionError("errors.unauthorized");
    }

    if (email !== existingUser.email) {
      const conflict = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (conflict && conflict.id !== ctx.actor.userId) {
        throw new ActionError("errors.emailInUse");
      }
    }

    const emailChanged = email !== existingUser.email;
    await prisma.user.update({
      where: { id: ctx.actor.userId },
      data: {
        name: parsedInput.name,
        email,
        emailVerified: emailChanged ? false : existingUser.emailVerified,
        phoneNumber: emptyToNull(parsedInput.phone),
        jobTitle: emptyToNull(parsedInput.jobTitle),
      },
    });

    if (emailChanged) {
      try {
        await auth.api.sendVerificationEmail({
          body: {
            email,
            callbackURL: "/verify-email",
          },
          headers: await headers(),
        });
      } catch (error) {
        logUnexpectedError("settings.email", error);
      }
    }

    revalidatePath("/settings/profile");
    revalidatePath("/", "layout");
    return { ok: true };
  });
