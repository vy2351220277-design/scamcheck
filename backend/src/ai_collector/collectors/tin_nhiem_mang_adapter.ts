import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class TinNhiemMangAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'TIN_NHIEM_MANG';
  protected seedUrls = ['https://tinnhiemmang.vn/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|gi[aả] m[aạ]o|gi[aả] danh|phishing|ng[aâ]n h[aà]ng|s[oố] [tài khoản|điện thoại]|email|website|c[aả]nh b[aá]o|m[aạ]ng x[aã] h[o0]i|t[aà]i kho[aả]n/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
