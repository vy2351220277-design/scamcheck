import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class AnToanThongTinAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'AN_TOAN_THONG_TIN';
  protected seedUrls = ['https://antoanthongtin.vn/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|gi[aả] m[aạ]o|gi[aả] danh|phishing|s[oố] [tài khoản|điện thoại]|email|ng[aâ]n h[aà]ng|giao d[iị]ch/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
