"use client";
import { useCallback, useRef, useState } from "react";
import { newClientRequestId } from "./helpers";

/**
 * Keeps one idempotency key per identical payload. Retries replay the same
 * request; editing the form rotates the key so changed payloads are not
 * rejected as IDEMPOTENCY_CONFLICT.
 */
export function useClientRequestId() {
  const keyRef = useRef(newClientRequestId());
  const signatureRef = useRef<string | null>(null);
  const keyFor = useCallback((signature: string) => {
    if (signatureRef.current !== signature) {
      signatureRef.current = signature;
      keyRef.current = newClientRequestId();
    }
    return keyRef.current;
  }, []);
  const reset = useCallback(() => {
    signatureRef.current = null;
    keyRef.current = newClientRequestId();
  }, []);
  return { keyFor, reset };
}

/**
 * Shows a message only while the target key stays the same, so stale errors
 * disappear when the dialog switches to another record without an effect.
 */
export function useTargetedMessage(targetKey: string) {
  const [entry, setEntry] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const message = entry && entry.key === targetKey ? entry.message : null;
  const setMessage = (value: string | null) => {
    setEntry(value === null ? null : { key: targetKey, message: value });
  };
  return [message, setMessage] as const;
}
