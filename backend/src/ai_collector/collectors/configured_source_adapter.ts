import { SourceType } from '@prisma/client';
import { createArticleKey } from '../normalizer';
import { AiCollectorRepository } from '../repository';
import { PublicSourceConfig } from '../sources';
import { CollectedItem, CollectorAdapter } from '../types';
import { cleanContent } from '../content_extractor';
import { Fetcher, PublicSourceClient } from './public_source_client';

function decodeXml(value: string) {
  return value
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/i, '$1')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&#x([\da-f]+);/gi, (_match, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

function tagValue(xml: string, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const value = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}\\s*>`, 'i'))?.[1];
  return value ? decodeXml(value).trim() : '';
}

function stripHtml(value: string) {
  return decodeXml(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDate(value: string) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date : null;
}

function parseLocations(xml: string) {
  const entries = Array.from(xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi));
  return entries.map((match) => ({
    url: tagValue(match[1], 'loc'),
    title: tagValue(match[1], 'news:title'),
    date: tagValue(match[1], 'news:publication_date') || tagValue(match[1], 'lastmod'),
  })).filter((item) => item.url);
}

function sameOriginHttpsUrl(value: string, sourceUrl: string) {
  try {
    const url = new URL(value, sourceUrl);
    const source = new URL(sourceUrl);
    const hostname = (host: string) => host.toLowerCase().replace(/^www\./, '');
    if (hostname(url.hostname) !== hostname(source.hostname)) return null;
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return null;
  }
}

function makeItem(source: PublicSourceConfig, id: string, url: string, title: string, content: string, publishedAt: Date | null): CollectedItem {
  return {
    id,
    title: title.slice(0, 200),
    content,
    source: source.id,
    sourceType: SourceType.WEBSITE,
    sourceUrl: url,
    publishedAt,
    collectedAt: new Date(),
  };
}

export class ConfiguredSourceAdapter implements CollectorAdapter {
  name = 'website' as const;
  private readonly client: PublicSourceClient;
  private readonly repository = new AiCollectorRepository();
  private unavailable = false;

  constructor(private readonly source: PublicSourceConfig, fetcher?: Fetcher) {
    this.client = new PublicSourceClient(fetcher);
  }

  async collect(): Promise<CollectedItem[]> {
    console.log(`[${this.source.id}] SOURCE START kind=${this.source.kind} maxPages=${this.source.maxPages}`);
    this.unavailable = false;
    const response = await this.client.get(this.source.url);
    if (!response || !response.ok) {
      this.unavailable = true;
      console.warn(`[${this.source.id}] SOURCE_UNAVAILABLE status=${response?.status ?? 'no-response'} url=${this.source.url}`);
      return [];
    }

    const document = await response.text();
    const items = this.source.kind === 'rss'
      ? await this.collectRss(document)
      : await this.collectSitemap(document);
    console.log(`[${this.source.id}] ITEMS COLLECTED ${items.length}`);
    return items;
  }

  getLastRunStatus() {
    return this.unavailable ? 'UNAVAILABLE' as const : 'AVAILABLE' as const;
  }

  getHttpMetrics() {
    return this.client.getMetrics();
  }

  private async collectRss(xml: string) {
    const entries = Array.from(xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)).slice(0, this.source.maxPages);
    const items: CollectedItem[] = [];

    for (const [index, match] of entries.entries()) {
      const itemXml = match[1];
      const title = stripHtml(tagValue(itemXml, 'title'));
      const rawUrl = stripHtml(tagValue(itemXml, 'link'))
        || itemXml.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1]
        || '';
      const url = sameOriginHttpsUrl(rawUrl, this.source.url);
      if (!url || await this.repository.isArticleProcessed(url)) continue;

      const description = stripHtml(tagValue(itemXml, 'content:encoded') || tagValue(itemXml, 'description'));
      let content = [title, description].filter(Boolean).join('\n\n');
      if (content.length < 100) {
        const page = await this.client.get(url);
        if (page?.ok && page.contentType.includes('text/html')) {
          const html = await page.text();
          const cleaned = cleanContent(html, title);
          content = [cleaned.title, cleaned.content].filter(Boolean).join('\n\n');
        }
      }

      if (content.length >= 20) {
        items.push(makeItem(
          this.source,
          `${this.source.id}-${createArticleKey(url)}`,
          url,
          title || 'Public warning article',
          content,
          parseDate(tagValue(itemXml, 'pubDate') || tagValue(itemXml, 'dc:date')),
        ));
      }
    }
    return items;
  }

  private async collectSitemap(xml: string) {
    const sitemapUrls = xml.match(/<sitemap\b[^>]*>[\s\S]*?<\/sitemap>/gi)
      ?.map((entry) => tagValue(entry, 'loc'))
      .filter(Boolean) || [];
    const urlsets = [xml];
    for (const rawSitemapUrl of sitemapUrls.slice(0, 3)) {
      const sitemapUrl = sameOriginHttpsUrl(rawSitemapUrl, this.source.url);
      if (!sitemapUrl) continue;
      const response = await this.client.get(sitemapUrl);
      if (response?.ok) urlsets.push(await response.text());
      else this.unavailable = true;
    }

    const includePattern = this.source.includePattern ? new RegExp(this.source.includePattern, 'i') : null;
    const candidates = urlsets.flatMap(parseLocations)
      .map((entry) => ({ ...entry, url: sameOriginHttpsUrl(entry.url, this.source.url) }))
      .filter((entry): entry is typeof entry & { url: string } => Boolean(entry.url))
      .filter((entry) => !includePattern || includePattern.test(`${entry.url} ${entry.title}`))
      .slice(0, this.source.maxPages);
    const items: CollectedItem[] = [];

    for (const [index, entry] of candidates.entries()) {
      if (await this.repository.isArticleProcessed(entry.url)) continue;
      const response = await this.client.get(entry.url);
      if (!response?.ok || !response.contentType.includes('text/html')) {
        this.unavailable = true;
        console.warn(`[${this.source.id}] ARTICLE_UNAVAILABLE status=${response?.status ?? 'no-response'} url=${entry.url}`);
        continue;
      }
      const html = await response.text();
      const parsedTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || entry.title;
      const cleaned = cleanContent(html, stripHtml(parsedTitle));
      if (cleaned.content.length < 20) continue;
      items.push(makeItem(
        this.source,
        `${this.source.id}-${createArticleKey(entry.url)}-${index}`,
        entry.url,
        cleaned.title || entry.title || 'Public article',
        cleaned.content,
        parseDate(entry.date),
      ));
    }
    return items;
  }
}
