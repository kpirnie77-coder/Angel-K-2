import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/utils";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/api/", "/claim/", "/search?", "/signin", "/advertise/checkout"] }],
    sitemap: siteUrl("/sitemap.xml"),
    host: siteUrl("/"),
  };
}
