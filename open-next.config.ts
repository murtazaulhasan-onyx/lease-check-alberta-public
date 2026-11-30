import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache: the app has no ISR data and stores nothing server-side.
export default defineCloudflareConfig({});
