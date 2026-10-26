const entityPattern = /(?:\+?84|0)(?:[\s().-]?\d){8,10}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|(?:stk|so tai khoan|so tk|tai khoan|account|bank)[^\d]{0,30}\d(?:[\s.-]?\d){7,18}/i;
const alertPattern = /canh bao|lua dao|scam|gia danh|gia mao|chuyen tien|mat tien|chiem doat|phishing|to cao|bao cao|fraud|mạo danh|lừa đảo|cảnh báo/i;
const blockPattern = /<(?:script|style|noscript|nav|header|footer|aside|menu|sidebar|form)\b[\s\S]*?<\/\s*(?:script|style|noscript|nav|header|footer|aside|menu|sidebar|form)\s*>/gi;

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function normalizeText(value: string) {
  return decodeHtml(value)
    .replace(/\b(?:home|library_books|travel_explore|phone_iphone|verified_user|campaign|receipt_long|expand_more|report_problem)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fold(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

function limitAtWord(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  const shortened = value.slice(0, maxLength + 1);
  const boundary = shortened.lastIndexOf(' ');
  return shortened.slice(0, boundary > 0 ? boundary : maxLength).trim();
}

function extractBlocks(html: string) {
  const withoutChrome = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(blockPattern, ' ')
    .replace(/<\/?a\b[^>]*>/gi, ' ')
    .replace(/<\/(?:article|main|section|p|h[1-6]|li|div|br)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const seen = new Set<string>();
  return withoutChrome
    .split(/\r?\n/)
    .map(normalizeText)
    .filter((block) => block.length >= 8)
    .filter((block) => {
      const key = fold(block);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function cleanContent(html: string, rawTitle?: string | null) {
  const blocks = extractBlocks(html);
  const indexedBlocks = blocks.map((block, index) => ({ block, index, text: fold(block) }));
  const entityIndexes = indexedBlocks.filter(({ text }) => entityPattern.test(text));
  const alertIndexes = indexedBlocks.filter(({ text }) => alertPattern.test(text));
  const relevantIndexes = [...entityIndexes, ...alertIndexes.filter(({ index }) => !entityIndexes.some((item) => item.index === index))];

  const selectedIndexes = new Set<number>();
  for (const { index } of relevantIndexes.slice(0, 3)) {
    selectedIndexes.add(index);
    if (index > 0) selectedIndexes.add(index - 1);
    if (index + 1 < blocks.length) selectedIndexes.add(index + 1);
  }

  for (const { index } of entityIndexes.slice(0, 3)) {
    const nearbyAlert = alertIndexes.find((candidate) => candidate.index > index && candidate.index <= index + 15);
    if (nearbyAlert) selectedIndexes.add(nearbyAlert.index);
  }

  const selected = Array.from(selectedIndexes).sort((a, b) => a - b).map((index) => blocks[index]);
  const fallback = blocks.filter((block) => alertPattern.test(fold(block))).slice(0, 3);
  const content = limitAtWord((selected.length ? selected : (fallback.length ? fallback : blocks.slice(0, 3))).join('\n\n'), 1000);
  const title = limitAtWord(normalizeText(rawTitle || blocks[0] || 'Website warning'), 200);

  return { title, content };
}

export function cleanSignalContent(content: string, value: string, context: string) {
  const blocks = content.split(/\n\n+/).map(normalizeText).filter(Boolean);
  const valueIndex = blocks.findIndex((block) => block.includes(value));
  const alertIndex = blocks.findIndex((block) => alertPattern.test(fold(block)));
  const selected = new Set<number>();

  if (valueIndex >= 0) {
    selected.add(valueIndex);
    if (valueIndex > 0) selected.add(valueIndex - 1);
    if (valueIndex + 1 < blocks.length) selected.add(valueIndex + 1);
  }
  if (alertIndex >= 0) selected.add(alertIndex);

  const excerpt = Array.from(selected).sort((a, b) => a - b).map((index) => blocks[index]).join('\n\n');
  return limitAtWord(normalizeText(excerpt || context), 1000);
}
