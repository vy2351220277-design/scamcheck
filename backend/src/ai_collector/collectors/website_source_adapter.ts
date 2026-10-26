import { SourceType } from '@prisma/client';
import { CollectedItem, CollectorAdapter } from '../types';
import { cleanContent } from '../content_extractor';

type FetchResponse = { ok: boolean; status: number; contentType: string; text(): Promise<string> };
type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<FetchResponse>;

const userAgent = 'SCAMCHECK-AI-Collector/1.0 (+public-source-only)';
const timeoutMs = 10000;
const maxPagesPerSource = 6;

function stripHtml(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstMatch(html: string, pattern: RegExp) {
  return html.match(pattern)?.[1]?.trim() || null;
}

function parseDate(html: string) {
  const value = firstMatch(html, /<meta[^>]+(?:property|name)=["'](?:article:published_time|date|pubdate)["'][^>]+content=["']([^"']+)["']/i)
    || firstMatch(html, /<time[^>]+datetime=["']([^"']+)["']/i);
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function resolveLinks(html: string, pageUrl: string) {
  const page = new URL(pageUrl);
  const links = new Map<string, string>();
  for (const match of html.matchAll(/<a\b[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const url = new URL(match[1], pageUrl);
      if (url.origin !== page.origin || url.pathname === page.pathname || /\.(?:jpg|jpeg|png|gif|webp|svg|css|js|pdf|zip)$/i.test(url.pathname)) continue;
      url.hash = '';
      const label = stripHtml(match[2]);
      links.set(url.toString(), `${label} ${url.pathname}`.trim());
    } catch {
      continue;
    }
  }
  return Array.from(links.entries());
}

function robotsAllows(robots: string, targetUrl: string) {
  const lines = robots.split(/\r?\n/).map((line) => line.split('#')[0].trim());
  let applies = false;
  let rules: { allow: boolean; path: string }[] = [];
  for (const line of lines) {
    const [key, rawValue = ''] = line.split(':', 2);
    const value = rawValue.trim();
    if (key.toLowerCase() === 'user-agent') {
      if (applies && rules.length) break;
      applies = value === '*' || value.toLowerCase() === userAgent.toLowerCase();
      rules = [];
    } else if (applies && (key.toLowerCase() === 'allow' || key.toLowerCase() === 'disallow') && value) {
      rules.push({ allow: key.toLowerCase() === 'allow', path: value.replace(/\\$$/, '') });
    }
  }
  const path = new URL(targetUrl).pathname;
  const matches = rules.filter((rule) => path.startsWith(rule.path)).sort((a, b) => b.path.length - a.path.length);
  return matches[0]?.allow !== false;
}

export abstract class WebsiteSourceAdapter implements CollectorAdapter {
  abstract readonly name: 'website';
  protected abstract readonly sourceName: string;
  protected abstract readonly seedUrls: string[];
  protected abstract readonly relevancePattern: RegExp;
  private readonly fetcher: Fetcher;
  private readonly checkedRobots = new Map<string, string | null>();
  private encounteredUnavailable = false;

  constructor(fetcher?: Fetcher) {
    this.fetcher = fetcher || (async (url, init) => {
      const response = await fetch(url, init);
      return {
        ok: response.ok,
        status: response.status,
        contentType: response.headers.get('content-type') || '',
        text: () => response.text(),
      };
    });
  }

  async collect(): Promise<CollectedItem[]> {
    console.log(`[${this.sourceName}] SOURCE START`);
    const collected: CollectedItem[] = [];
    this.encounteredUnavailable = false;
    const visited = new Set<string>();

    for (const seedUrl of this.seedUrls) {
      if (collected.length >= maxPagesPerSource) break;
      const page = await this.readPublicPage(seedUrl);
      if (!page) continue;
      visited.add(seedUrl);
      this.addItem(collected, page.url, page.html, page.title);

      for (const [url, hint] of resolveLinks(page.html, page.url)) {
        if (collected.length >= maxPagesPerSource || visited.has(url) || !this.relevancePattern.test(hint)) continue;
        visited.add(url);
        const linkedPage = await this.readPublicPage(url);
        if (linkedPage) this.addItem(collected, linkedPage.url, linkedPage.html, linkedPage.title);
      }
    }

    console.log(`[${this.sourceName}] SOURCE ${this.encounteredUnavailable && collected.length === 0 ? 'UNAVAILABLE' : 'SUCCESS'}`);
    console.log(`[${this.sourceName}] ITEMS COLLECTED ${collected.length}`);
    return collected;
  }

  getLastRunStatus() {
    return this.encounteredUnavailable ? 'UNAVAILABLE' as const : 'AVAILABLE' as const;
  }

  private addItem(collected: CollectedItem[], url: string, html: string, title: string | null) {
    const cleaned = cleanContent(html, title);
    if (cleaned.content.length < 20 || (!this.relevancePattern.test(cleaned.content) && !this.relevancePattern.test(cleaned.title))) return;
    collected.push({
      id: `${this.sourceName}-${url}`,
      title: cleaned.title,
      content: cleaned.content,
      source: this.sourceName,
      sourceType: SourceType.WEBSITE,
      sourceUrl: url,
      publishedAt: parseDate(html),
      collectedAt: new Date(),
    });
  }

  private async readPublicPage(url: string) {
    try {
      const target = new URL(url);
      const robotsUrl = `${target.origin}/robots.txt`;
      let robots = this.checkedRobots.get(target.origin);
      if (robots === undefined) {
        const response = await this.request(robotsUrl);
        robots = response?.ok ? await response.text() : null;
        this.checkedRobots.set(target.origin, robots);
      }
      if (robots && !robotsAllows(robots, url)) {
        this.encounteredUnavailable = true;
        console.warn(`[${this.sourceName}] SOURCE_DISABLED robots disallows ${url}`);
        console.warn(`[${this.sourceName}] ERROR robots disallows public URL`);
        return null;
      }
      const response = await this.request(url);
      if (!response) {
        this.encounteredUnavailable = true;
        console.warn(`[${this.sourceName}] SOURCE_UNAVAILABLE ${url}`);
        console.warn(`[${this.sourceName}] ERROR request unavailable`);
        return null;
      }
      if (!response.ok || !response.contentType.includes('text/html')) {
        this.encounteredUnavailable = true;
        console.warn(`[${this.sourceName}] SOURCE_UNAVAILABLE status=${response.status} url=${url}`);
        console.warn(`[${this.sourceName}] ERROR unsupported response`);
        return null;
      }
      const html = await response.text();
      const title = firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
      return { url, html, title: title ? stripHtml(title) : null };
    } catch (error) {
      this.encounteredUnavailable = true;
      console.warn(`[${this.sourceName}] SOURCE_FAILED ${url}`, error instanceof Error ? error.message : 'unknown error');
      console.warn(`[${this.sourceName}] ERROR request failed`);
      return null;
    }
  }

  private async request(url: string) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await this.fetcher(url, { headers: { 'User-Agent': userAgent, Accept: 'text/html,text/plain,application/xml' }, signal: controller.signal });
      } catch (error) {
        if (attempt === 1) throw error;
        await new Promise((resolve) => setTimeout(resolve, 300));
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }
}

export type { Fetcher, FetchResponse };
