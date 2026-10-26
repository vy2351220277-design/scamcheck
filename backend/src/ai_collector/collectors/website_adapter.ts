import { CollectedItem, CollectorAdapter, CollectorSourceResult } from '../types';
import { WebsiteSourceAdapter } from './website_source_adapter';
import { AnToanThongTinAdapter } from './an_toan_thong_tin_adapter';
import { CheckAdUyTinAdapter } from './check_ad_uy_tin_adapter';
import { ChongLuaDao247Adapter } from './chong_lua_dao_247_adapter';
import { OneTouchAdapter } from './one_touch_adapter';
import { ScamVNAdapter } from './scam_vn_adapter';
import { TinNhiemMangAdapter } from './tin_nhiem_mang_adapter';
import { TraCuuSDTAdapter } from './tra_cuu_sdt_adapter';
import { TraCuuSoAdapter } from './tra_cuu_so_adapter';
import { TraCuuSoLaAdapter } from './tra_cuu_so_la_adapter';
import { VTrustAdapter } from './vtrust_adapter';

export class WebsiteAdapter implements CollectorAdapter {
  name = 'website' as const;
  private readonly sources: Array<[string, WebsiteSourceAdapter]> = [
    ['SCAM_VN', new ScamVNAdapter()],
    ['AN_TOAN_THONG_TIN', new AnToanThongTinAdapter()],
    ['VTRUST', new VTrustAdapter()],
    ['CHECKADUYTIN', new CheckAdUyTinAdapter()],
    ['CHONG_LUA_DAO_247', new ChongLuaDao247Adapter()],
    ['TIN_NHIEM_MANG', new TinNhiemMangAdapter()],
    ['TRA_CUU_SO', new TraCuuSoAdapter()],
    ['TRA_CUU_SO_LA', new TraCuuSoLaAdapter()],
    ['TRA_CUU_SDT', new TraCuuSDTAdapter()],
    ['ONE_TOUCH', new OneTouchAdapter()],
  ];
  private sourceResults: CollectorSourceResult[] = [];

  async collect(): Promise<CollectedItem[]> {
    const items: CollectedItem[] = [];
    this.sourceResults = [];
    for (const [sourceName, source] of this.sources) {
      try {
        const collected = await source.collect();
        items.push(...collected);
        const unavailable = source.getLastRunStatus() === 'UNAVAILABLE';
        this.sourceResults.push({
          source: sourceName,
          status: collected.length > 0 ? 'SUCCESS' : unavailable ? 'FAILED' : 'EMPTY',
          collectedCount: collected.length,
          ...(unavailable && collected.length === 0 ? { error: 'Public source unavailable, blocked, or returned an unsupported response' } : {}),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown collector error';
        console.warn(`[${sourceName}] SOURCE_FAILED`, message);
        this.sourceResults.push({ source: sourceName, status: 'FAILED', collectedCount: 0, error: message });
      }
    }
    return items;
  }

  getSourceResults() {
    return this.sourceResults;
  }
}
