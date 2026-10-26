import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class TraCuuSoLaAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'TRA_CUU_SO_LA';
  protected seedUrls = ['https://tracuusola.com/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|ph[aá]n [aá]nh|c[aả]nh b[aá]o|s[oố] [điện thoại|đt]|phone|gia m[aạ]o|mạng x[aã] h[o0]i|email|ng[aâ]n h[aà]ng/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
