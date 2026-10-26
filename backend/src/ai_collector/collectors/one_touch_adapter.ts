import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class OneTouchAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'ONE_TOUCH';
  protected seedUrls = ['https://onetouch.mic.gov.vn/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|c[aả]nh b[aá]o|scam|phishing|s[oố] [tài khoản|điện thoại]|email|ng[aâ]n h[aà]ng|website|gi[aả] m[aạ]o|t[h]ủ [dđ]o[aạ]n|m[o0] t[aả]/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
