import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/csp";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Logo uploads in the admin listing editor (logos are capped at 1.5 MB).
  // inlineCss: the stylesheet (~6 KB gzipped) ships in the HTML, saving a render-blocking round trip.
  experimental: { serverActions: { bodySizeLimit: "2mb" }, inlineCss: true },
  images: {
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // www -> apex is handled at Cloudflare/Vercel domain config; this is a fallback.
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.idaholegal.org" }],
        destination: "https://idaholegal.org/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

// Lets `next dev` read Cloudflare bindings (Hyperdrive etc.) from wrangler.jsonc. No effect on Vercel builds.
if (process.env.NODE_ENV === "development" && process.env.CLOUDFLARE_DEV === "1") {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
