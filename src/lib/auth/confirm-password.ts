import "server-only";
import { cookies } from "next/headers";
import {
  CONFIRM_PASSWORD_MAX_AGE_SECONDS,
  signPasswordConfirmation,
  verifyPasswordConfirmationToken,
} from "@/lib/auth/confirm-password-token";
const CONFIRM_PASSWORD_COOKIE = "pwd_confirmed";
export async function hasRecentPasswordConfirmation() {
  const cookieStore = await cookies();
  const value = cookieStore.get(CONFIRM_PASSWORD_COOKIE)?.value;
  return verifyPasswordConfirmationToken(value, process.env.BETTER_AUTH_SECRET);
}
export async function setPasswordConfirmed() {
  const cookieStore = await cookies();
  const timestamp = Date.now();
  const value = signPasswordConfirmation(
    timestamp,
    process.env.BETTER_AUTH_SECRET ?? "",
  );
  cookieStore.set(CONFIRM_PASSWORD_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: CONFIRM_PASSWORD_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}
export async function clearPasswordConfirmation() {
  const cookieStore = await cookies();
  cookieStore.delete(CONFIRM_PASSWORD_COOKIE);
}
