import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/utils";

// Private paths every crawler stays out of.
const PRIVATE_PATHS = ["/admin", "/dashboard", "/api/", "/claim/", "/search?", "/signin", "/advertise/checkout"];

// Search and AI crawlers the owner wants explicitly allowed (December 2026). A crawler that finds
// its own group ignores the `*` group, so this group repeats the same private-path rules.
const AI_CRAWLERS = [
  // OpenAI (ChatGPT)
  "OAI-SearchBot",
  "GPTBot",
  "ChatGPT-User",
  // Anthropic (Claude)
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Claude-Web",
  "anthropic-ai",
  // Google (Search, Gemini, AI Overviews)
  "Googlebot",
  "Google-Extended",
  // Others
  "PerplexityBot",
  "Applebot",
  "Applebot-Extended",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE_PATHS },
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: siteUrl("/sitemap.xml"),
    host: siteUrl("/"),
  };
}
