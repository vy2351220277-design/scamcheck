import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class TraCuuSDTAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'TRA_CUU_SDT';
  protected seedUrls = ['https://tracuusdt.com/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|c[aả]nh b[aá]o|s[oố] [điện thoại|đt]|phone|m[o0] t[aả]|ng[aâ]n h[aà]ng|gia m[aạ]o|email/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
