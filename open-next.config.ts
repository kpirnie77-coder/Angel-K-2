import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache bucket yet: pages render on request, as they did on Vercel without ISR storage.
export default defineCloudflareConfig({});
