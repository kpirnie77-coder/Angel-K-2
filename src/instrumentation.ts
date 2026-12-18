/** Runs once when the server starts. In production, refuse to start with a broken core configuration. */
export async function register() {
  // Written as a positive NEXT_RUNTIME check so the edge build (the middleware) drops this import.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NODE_ENV !== "production") return;
    const { assertProductionEnv } = await import("@/lib/env");
    assertProductionEnv();
  }
}
