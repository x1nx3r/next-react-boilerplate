"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { isStandalonePwa } from "@/lib/auth/post-login-path";

/**
 * Existing installs may keep a cached manifest start_url of "/". The root
 * server page cannot read display-mode, so resolve the launch destination on
 * the client: installed apps open My Attendance, browsers keep /dashboard.
 */
export function RootLaunchRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace(isStandalonePwa() ? "/me/attendance" : "/dashboard");
  }, [router]);

  return null;
}
