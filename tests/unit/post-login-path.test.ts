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

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signInEmail: vi.fn(),
  signInSocial: vi.fn(),
}));

const messages: Record<string, string> = {
  "auth.login.submit": "Sign in",
  "auth.login.google": "Sign in with Google",
  "auth.login.or": "or",
  "auth.login.remember": "Remember me",
  "auth.login.forgot": "Forgot your password?",
  "auth.fields.email": "Email",
  "auth.fields.password": "Password",
  "errors.unexpected": "Something went wrong. Try again.",
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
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
      email: mocks.signInEmail,
      social: mocks.signInSocial,
    },
  },
}));

import { LoginForm } from "@/components/auth/login-form";
import {
  defaultPostLoginPath,
  isMobileViewport,
  isStandalonePwa,
  POST_LOGIN_DESKTOP_PATH,
  POST_LOGIN_MOBILE_PATH,
} from "@/lib/auth/post-login-path";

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

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
}

const originalWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;

function setStandaloneDisplayMode(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes("display-mode: standalone") ? matches : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

afterEach(() => {
  cleanup();
  setViewportWidth(originalWidth);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  mocks.push.mockReset();
  mocks.refresh.mockReset();
  mocks.signInEmail.mockReset();
  mocks.signInSocial.mockReset();
});

describe("post-login destination", () => {
  it("uses attendance on mobile and dashboard on desktop", () => {
    expect(defaultPostLoginPath(true)).toBe(POST_LOGIN_MOBILE_PATH);
    expect(defaultPostLoginPath(false)).toBe(POST_LOGIN_DESKTOP_PATH);

    setViewportWidth(390);
    expect(isMobileViewport()).toBe(true);
    expect(defaultPostLoginPath()).toBe("/me/attendance");

    setViewportWidth(1024);
    expect(isMobileViewport()).toBe(false);
    expect(defaultPostLoginPath()).toBe("/dashboard");
  });

  it("uses attendance for standalone PWA even on a desktop viewport", () => {
    setViewportWidth(1024);
    setStandaloneDisplayMode(true);
    expect(isStandalonePwa()).toBe(true);
    expect(defaultPostLoginPath()).toBe(POST_LOGIN_MOBILE_PATH);
  });

  it("sends password login to attendance on mobile", async () => {
    setViewportWidth(390);
    mocks.signInEmail.mockResolvedValue({ data: null, error: null });
    render(createElement(LoginForm, {}));

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "employee@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in$/ }));

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/me/attendance"),
    );
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("sends password login to dashboard on desktop", async () => {
    setViewportWidth(1024);
    mocks.signInEmail.mockResolvedValue({ data: null, error: null });
    render(createElement(LoginForm, {}));

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "employee@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in$/ }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/dashboard"));
  });

  it("uses attendance for Google sign-in on mobile and keeps explicit next", async () => {
    setViewportWidth(390);
    mocks.signInSocial.mockResolvedValue({
      data: {
        redirect: true,
        url: "https://accounts.google.com/o/oauth2/auth",
      },
      error: null,
    });

    render(createElement(LoginForm, { googleEnabled: true }));
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    );
    await waitFor(() =>
      expect(mocks.signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/me/attendance",
      }),
    );

    mocks.signInSocial.mockClear();
    cleanup();
    render(
      createElement(LoginForm, { googleEnabled: true, next: "/me/leave" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    );
    await waitFor(() =>
      expect(mocks.signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/me/leave",
      }),
    );
  });
});
