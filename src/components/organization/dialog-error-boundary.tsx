"use client";
import { Component, type ReactNode } from "react";
import { FormAlert } from "@/components/auth/form-alert";

/**
 * Keeps a dialog render failure contained to the dialog body instead of
 * crashing the whole /organization route.
 */
export class DialogErrorBoundary extends Component<
  { children: ReactNode; fallbackMessage: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <FormAlert message={this.props.fallbackMessage} />;
    }
    return this.props.children;
  }
}
