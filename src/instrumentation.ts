/** Runs once when the server starts. In production, refuse to start with a broken core configuration. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { assertProductionEnv } = await import("@/lib/env");
  assertProductionEnv();
}
