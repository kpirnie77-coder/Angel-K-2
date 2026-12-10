/**
 * Minimal robots.txt support (RFC 9309): pick the group for our user agent (else "*"),
 * then the longest matching Allow/Disallow rule wins; Allow wins ties. `*` and `$` are honored.
 */
export const BOT_NAME = "IdahoLegalBot";
export const USER_AGENT = `${BOT_NAME}/1.0 (+https://idaholegal.org/about#bot)`;

type Rule = { allow: boolean; pattern: string };

export function parseRobots(text: string, agent = BOT_NAME) {
  const groups: { agents: string[]; rules: Rule[]; crawlDelay?: number }[] = [];
  let current: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" || key === "disallow") {
      if (value) current.rules.push({ allow: key === "allow", pattern: value });
    } else if (key === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n)) current.crawlDelay = n;
    }
  }
  const a = agent.toLowerCase();
  const group = groups.find((g) => g.agents.some((x) => x !== "*" && a.startsWith(x))) ?? groups.find((g) => g.agents.includes("*"));
  return { rules: group?.rules ?? [], crawlDelay: group?.crawlDelay };
}

function matches(pattern: string, path: string) {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern).split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}

export function isAllowed(robots: ReturnType<typeof parseRobots>, pathWithQuery: string) {
  let best: Rule | null = null;
  for (const r of robots.rules) {
    if (!matches(r.pattern, pathWithQuery)) continue;
    if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}
