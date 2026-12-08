import { mock } from "bun:test";

// "server-only" is resolved by Next.js at build time and has no package
// on disk, so stub it for the Bun test runner.
mock.module("server-only", () => ({}));
