import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class TraCuuSoAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'TRA_CUU_SO';
  protected seedUrls = ['https://tracuuso.com/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|c[aả]nh b[aá]o|s[oố] [điện thoại|đt]|phone|giao d[iị]ch|ng[aâ]n h[aà]ng|t[oố] c[aá]o|mạng x[aã] h[o0]i|email/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
