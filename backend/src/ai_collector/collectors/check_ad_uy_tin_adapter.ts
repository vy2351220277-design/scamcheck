import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class CheckAdUyTinAdapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'CHECKADUYTIN';
  protected seedUrls = ['https://checkaduytin.vn/', 'https://checkaduytin.vn/to-cao-lua-dao/', 'https://checkaduytin.vn/bai-viet'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|scam|s[oố] [tài khoản|điện thoại]|social|zalo|facebook|c[aả]nh b[aá]o|t[oố] c[aá]o/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
