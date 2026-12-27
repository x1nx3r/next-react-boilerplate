// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const authMocks = vi.hoisted(() => ({
  signInSocial: vi.fn(),
}));

const messages: Record<string, string> = {
  "auth.login.title": "Sign in",
  "auth.login.submit": "Sign in",
  "auth.login.google": "Sign in with Google",
  "auth.login.or": "or",
  "auth.login.remember": "Remember me",
  "auth.login.forgot": "Forgot your password?",
  "auth.fields.email": "Email",
  "auth.fields.password": "Password",
  "auth.messages.notProvisioned":
    "This Google account is not provisioned. Contact your HR administrator.",
  "errors.accountInactive": "Your account is not active.",
  "errors.unexpected": "Something went wrong. Try again.",
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/link", async () => {
  const React = await import("react");
  return {
    default: ({
      href,
      children,
      ...props
    }: {
      href?: string;
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => React.createElement("a", { href: href ?? "", ...props }, children),
  };
});
vi.mock("next-intl", () => ({
  useTranslations: (namespace?: string) => (key: string) => {
    const full = namespace ? `${namespace}.${key}` : key;
    return messages[full] ?? full;
  },
}));
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: {
    signIn: {
      social: authMocks.signInSocial,
    },
  },
}));

import { LoginForm } from "@/components/auth/login-form";

if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (
    globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }
  ).ResizeObserver = ResizeObserverStub;
}

afterEach(() => {
  cleanup();
  authMocks.signInSocial.mockReset();
});

describe("Google OIDC login gating", () => {
  it("hides the Google button and keeps email/password when disabled", () => {
    render(createElement(LoginForm, {}));

    expect(
      screen.queryByRole("button", { name: "Sign in with Google" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sign in$/ }),
    ).toBeInTheDocument();
  });

  it("shows the Google button when enabled and starts Google sign-in", async () => {
    authMocks.signInSocial.mockResolvedValue({
      data: {
        redirect: true,
        url: "https://accounts.google.com/o/oauth2/auth",
      },
      error: null,
    });

    render(
      createElement(LoginForm, {
        next: "/admin/users",
        googleEnabled: true,
      }),
    );

    const button = screen.getByRole("button", {
      name: "Sign in with Google",
    });
    expect(screen.getByText("or")).toBeInTheDocument();
    fireEvent.click(button);

    await waitFor(() =>
      expect(authMocks.signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/admin/users",
      }),
    );
  });

  it("falls back to /dashboard for an unsafe next path", async () => {
    authMocks.signInSocial.mockResolvedValue({
      data: {
        redirect: true,
        url: "https://accounts.google.com/o/oauth2/auth",
      },
      error: null,
    });

    render(
      createElement(LoginForm, {
        next: "//evil.example",
        googleEnabled: true,
      }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    );

    await waitFor(() =>
      expect(authMocks.signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/dashboard",
      }),
    );
  });

  it("shows the not-provisioned error from the social call", async () => {
    authMocks.signInSocial.mockResolvedValue({
      data: null,
      error: {
        code: "ACCOUNT_NOT_PROVISIONED",
        message: "ACCOUNT_NOT_PROVISIONED",
      },
    });

    render(createElement(LoginForm, { googleEnabled: true }));

    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    );

    expect(
      await screen.findByText(
        "This Google account is not provisioned. Contact your HR administrator.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ).toBeEnabled();
  });

  it("translates ACCOUNT_NOT_PROVISIONED from the callback redirect", () => {
    render(
      createElement(LoginForm, {
        googleEnabled: true,
        initialError: "ACCOUNT_NOT_PROVISIONED",
      }),
    );

    expect(
      screen.getByText(
        "This Google account is not provisioned. Contact your HR administrator.",
      ),
    ).toBeInTheDocument();
  });
});
