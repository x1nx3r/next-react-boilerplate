import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockState = vi.hoisted(() => ({
  smtpHost: "127.0.0.1" as string | undefined,
  sendMailError: new Error(
    "connect ECONNREFUSED for siti.personal@example.com token=secret-token",
  ),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  env: {
    get SMTP_HOST() {
      return mockState.smtpHost;
    },
    SMTP_PORT: 1025,
    SMTP_SECURE: false,
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    MAIL_FROM: "hello@example.com",
  },
}));
vi.mock("react-email", () => ({
  render: vi.fn(async () => "<p>rendered</p>"),
}));
vi.mock("@/emails/auth-email", () => ({
  ResetPasswordTemplate: () => null,
  VerifyEmailTemplate: () => null,
}));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async () => {
        throw mockState.sendMailError;
      },
    }),
  },
}));

import { sendAuthEmail } from "@/lib/mail/send-auth-email";

describe("auth email logging", () => {
  beforeEach(() => {
    mockState.smtpHost = "127.0.0.1";
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("never logs recipient address or credential-bearing link on failure", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await sendAuthEmail({
      to: "siti.personal@example.com",
      name: "Siti Rahma",
      url: "https://app.example/reset?token=secret-token",
      type: "reset-password",
    });
    expect(infoSpy).toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
    const logged = JSON.stringify({
      info: infoSpy.mock.calls,
      error: errorSpy.mock.calls,
    });
    expect(logged).not.toContain("siti.personal@example.com");
    expect(logged).not.toContain("Siti Rahma");
    expect(logged).not.toContain("secret-token");
    expect(logged).not.toContain("https://app.example/reset");
  });

  it("never logs recipient address or link when SMTP is not configured", async () => {
    mockState.smtpHost = undefined;
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await sendAuthEmail({
      to: "verify.person@example.com",
      name: "Budi",
      url: "https://app.example/verify?token=verify-token",
      type: "verify-email",
    });
    expect(infoSpy).toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    const logged = JSON.stringify(infoSpy.mock.calls);
    expect(logged).not.toContain("verify.person@example.com");
    expect(logged).not.toContain("Budi");
    expect(logged).not.toContain("verify-token");
    expect(logged).not.toContain("https://app.example/verify");
  });
});
