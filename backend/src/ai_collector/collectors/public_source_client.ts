export type FetchResponse = {
  ok: boolean;
  status: number;
  contentType: string;
  text(): Promise<string>;
  headers?: { get(name: string): string | null };
};

export type Fetcher = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal; redirect?: 'follow' | 'error' | 'manual' },
) => Promise<FetchResponse>;

const userAgent = 'SCAMCHECK-AI-Collector/1.0 (+public-source-only)';
const timeoutMs = 12000;
const maxAttempts = 3;
const minimumDomainDelayMs = 1000;
const maximumDomainDelayMs = 3000;
const robotsByOrigin = new Map<string, string | null>();
const lastRequestByOrigin = new Map<string, number>();

type RobotsRule = { allow: boolean; path: string };
type RobotsGroup = { agents: string[]; rules: RobotsRule[] };

function parseRobots(robots: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let group: RobotsGroup | null = null;
  let hasDirective = false;

  for (const rawLine of robots.split(/\r?\n/)) {
    const line = rawLine.split('#', 1)[0].trim();
    if (!line) continue;
    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (key === 'user-agent') {
      if (!group || hasDirective) {
        group = { agents: [], rules: [] };
        groups.push(group);
        hasDirective = false;
      }
      group.agents.push(value.toLowerCase());
    } else if (group && (key === 'allow' || key === 'disallow')) {
      hasDirective = true;
      if (value) group.rules.push({ allow: key === 'allow', path: value });
    }
  }

  return groups;
}

function isRobotsAllowed(robots: string, url: URL) {
  if (/content-signal:[^\r\n]*\bai-input\s*=\s*no\b/i.test(robots)) return false;
  const groups = parseRobots(robots);
  const agent = userAgent.toLowerCase();
  const applicable = groups.filter((group) => group.agents.some((name) =>
    name === '*' || (name && agent.includes(name))
  ));
  const rules = applicable.flatMap((group) => group.rules)
    .filter((rule) => {
      const path = `${url.pathname}${url.search}`;
      const escaped = rule.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$');
      return new RegExp(`^${escaped}`).test(path);
    })
    .sort((left, right) => right.path.length - left.path.length);
  return rules[0]?.allow !== false;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class PublicSourceClient {
  private readonly fetcher: Fetcher;
  private readonly enforceDelay: boolean;
  private readonly robotsByOrigin: Map<string, string | null>;
  private readonly lastRequestByOrigin: Map<string, number>;
  private readonly httpStatusCounts: Record<string, number> = {};
  private pagesSucceeded = 0;
  private pagesFailed = 0;

  constructor(fetcher?: Fetcher) {
    this.enforceDelay = !fetcher;
    this.robotsByOrigin = fetcher ? new Map() : robotsByOrigin;
    this.lastRequestByOrigin = fetcher ? new Map() : lastRequestByOrigin;
    this.fetcher = fetcher || (async (url, init) => {
      const response = await fetch(url, init);
      return {
        ok: response.ok,
        status: response.status,
        contentType: response.headers.get('content-type') || '',
        text: () => response.text(),
        headers: response.headers,
      };
    });
  }

  async get(url: string): Promise<FetchResponse | null> {
    const target = new URL(url);
    const robots = await this.getRobots(target.origin);
    if (robots === null) {
      console.warn(`[SCAMCHECK] SOURCE_DISABLED robots unavailable ${target.origin}`);
      return null;
    }
    if (robots && !isRobotsAllowed(robots, target)) {
      console.warn(`[SCAMCHECK] SOURCE_DISABLED robots disallows ${url}`);
      return null;
    }
    return this.request(url);
  }

  getMetrics() {
    return {
      pagesSucceeded: this.pagesSucceeded,
      pagesFailed: this.pagesFailed,
      httpStatusCounts: { ...this.httpStatusCounts },
    };
  }

  private async getRobots(origin: string) {
    if (this.robotsByOrigin.has(origin)) return this.robotsByOrigin.get(origin) ?? null;
    const response = await this.request(`${origin}/robots.txt`);
    if (!response) {
      this.robotsByOrigin.set(origin, null);
      return null;
    }
    if (!response.ok && (response.status === 401 || response.status === 403 || response.status === 429 || response.status >= 500)) {
      this.robotsByOrigin.set(origin, null);
      return null;
    }
    if (response.ok && !response.contentType.includes('text/plain')) {
      this.robotsByOrigin.set(origin, null);
      return null;
    }
    const text = response.ok ? await response.text() : '';
    this.robotsByOrigin.set(origin, text);
    return text;
  }

  private async request(url: string): Promise<FetchResponse | null> {
    const origin = new URL(url).origin;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (this.enforceDelay) {
        const previous = this.lastRequestByOrigin.get(origin);
        if (previous !== undefined) {
          const targetDelay = minimumDomainDelayMs + Math.floor(Math.random() * (maximumDomainDelayMs - minimumDomainDelayMs + 1));
          const remaining = targetDelay - (Date.now() - previous);
          if (remaining > 0) await wait(remaining);
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await this.fetcher(url, {
          headers: {
            'User-Agent': userAgent,
            Accept: 'text/html,application/rss+xml,application/xml,text/plain',
          },
          signal: controller.signal,
          redirect: 'manual',
        });
        const body = await response.text();
        this.lastRequestByOrigin.set(origin, Date.now());
        this.httpStatusCounts[String(response.status)] = (this.httpStatusCounts[String(response.status)] || 0) + 1;
        if (response.ok) this.pagesSucceeded += 1;
        else this.pagesFailed += 1;
        console.log(`[SCAMCHECK] HTTP status=${response.status} url=${url}`);
        if ((response.status === 429 || response.status >= 500) && attempt < maxAttempts - 1) {
          await wait(500 * (2 ** attempt) + Math.floor(Math.random() * 250));
          continue;
        }
        return { ...response, text: async () => body };
      } catch (error) {
        this.lastRequestByOrigin.set(origin, Date.now());
        this.pagesFailed += 1;
        const message = error instanceof Error ? error.message : 'Unknown request error';
        console.warn(`[SCAMCHECK] HTTP request failed url=${url} attempt=${attempt + 1}/${maxAttempts} error=${message}`);
        if (attempt === maxAttempts - 1) return null;
        await wait(500 * (2 ** attempt) + Math.floor(Math.random() * 250));
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }
}

export type { RobotsRule };
