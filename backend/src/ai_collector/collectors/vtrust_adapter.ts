import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class VTrustAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'VTRUST';
  protected seedUrls = ['https://vtrust.vn/vi'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|gi[aả] m[aạ]o|gi[aả] danh|phone|s[oố] [tài khoản|điện thoại]|email|website|t[aà]i kho[aả]n|c[aả]nh b[aá]o|fraud/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
