"use strict";
/**
 * Optional Node preload for deterministic manual captures: freezes wall-clock
 * time in the app server at MANUAL_FIXED_TIME (default matches capture.mjs).
 * Load with NODE_OPTIONS=--require scripts/manual/lib/frozen-clock.cjs; the
 * capture self-test loads it automatically for the server it starts.
 */
const fixedValue = process.env.MANUAL_FIXED_TIME || "2026-01-01T00:00:00.000Z";
const fixedMs = Date.parse(fixedValue);
if (Number.isFinite(fixedMs)) {
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super(fixedMs);
      } else {
        super(...args);
      }
    }
    static now() {
      return fixedMs;
    }
    // Next's server runtime does not see inherited static Date members, so
    // expose the statics the app calls directly.
    static UTC(...args) {
      return RealDate.UTC(...args);
    }
    static parse(...args) {
      return RealDate.parse(...args);
    }
  }
  global.Date = FixedDate;
}
