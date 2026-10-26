import { Fetcher, WebsiteSourceAdapter } from './website_source_adapter';

export class ChongLuaDao247Adapter extends WebsiteSourceAdapter {
  name = 'website' as const;
  protected sourceName = 'CHONG_LUA_DAO_247';
  protected seedUrls = ['https://chongluadao247.vn/'];
  protected relevancePattern = /l[uư]a [dđ][aả]o|scam|s[oố] [tài khoản|điện thoại]|c[aả]nh b[aá]o|c[oộ]ng [dđ][ồo]ng|ng[aâ]n h[aà]ng|email/i;

  constructor(fetcher?: Fetcher) {
    super(fetcher);
  }
}
