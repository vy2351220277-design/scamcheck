import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class ScamVNAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'SCAM_VN';
  protected seedUrls = ['https://scam.vn/'];
  protected relevancePattern = /scam|l[uư]a|c[aả]nh b[aá]o|s[oố] [tài khoản|điện thoại]|email|ng[aâ]n h[aà]ng|gi[aả] danh|gi[aả] m[aạ]o/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
