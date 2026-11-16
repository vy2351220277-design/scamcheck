import { SourceType } from '@prisma/client';
import { CollectedItem, CollectorAdapter } from '../types';
import { cleanContent } from '../content_extractor';
import { AiCollectorRepository } from '../repository';
import { Fetcher, PublicSourceClient } from './public_source_client';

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

export abstract class WebsiteSourceAdapter implements CollectorAdapter {
  abstract readonly name: 'website';
  protected abstract readonly sourceName: string;
  protected abstract readonly seedUrls: string[];
  protected abstract readonly relevancePattern: RegExp;
  private readonly client: PublicSourceClient;
  private readonly repository = new AiCollectorRepository();
  private encounteredUnavailable = false;

  constructor(fetcher?: Fetcher) {
    this.client = new PublicSourceClient(fetcher);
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
        if (await this.repository.isArticleProcessed(url)) continue;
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

  getHttpMetrics() {
    return this.client.getMetrics();
  }

  private addItem(collected: CollectedItem[], url: string, html: string, title: string | null) {
    const cleaned = cleanContent(html, title);
    if (cleaned.content.length < 20) return;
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
      const response = await this.client.get(url);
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
}

export type { Fetcher, FetchResponse } from './public_source_client';
