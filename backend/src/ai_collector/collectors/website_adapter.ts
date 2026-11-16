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
import { ConfiguredSourceAdapter } from './configured_source_adapter';
import { legacySources, publicSources } from '../sources';

export class WebsiteAdapter implements CollectorAdapter {
  name = 'website' as const;
  private readonly adapters: Record<string, WebsiteSourceAdapter> = {
    SCAM_VN: new ScamVNAdapter(),
    AN_TOAN_THONG_TIN: new AnToanThongTinAdapter(),
    VTRUST: new VTrustAdapter(),
    CHECKADUYTIN: new CheckAdUyTinAdapter(),
    CHONG_LUA_DAO_247: new ChongLuaDao247Adapter(),
    TIN_NHIEM_MANG: new TinNhiemMangAdapter(),
    TRA_CUU_SO: new TraCuuSoAdapter(),
    TRA_CUU_SO_LA: new TraCuuSoLaAdapter(),
    TRA_CUU_SDT: new TraCuuSDTAdapter(),
    ONE_TOUCH: new OneTouchAdapter(),
  };
  private readonly configuredAdapters = new Map(
    publicSources.map((source) => [source.id, new ConfiguredSourceAdapter(source)] as const)
  );
  private sourceResults: CollectorSourceResult[] = [];

  async collect(): Promise<CollectedItem[]> {
    const items: CollectedItem[] = [];
    this.sourceResults = [];
    for (const configured of legacySources) {
      const sourceName = configured.id;
      if (!configured.enabled) {
        console.warn(`[${sourceName}] SOURCE_DISABLED ${configured.note || 'Disabled in source configuration'}`);
        this.sourceResults.push({
          source: sourceName,
          enabled: false,
          status: 'FAILED',
          collectedCount: 0,
          error: configured.note || 'Disabled in source configuration',
        });
        continue;
      }

      const source = this.adapters[sourceName];
      try {
        const collected = await source.collect();
        items.push(...collected);
        const unavailable = source.getLastRunStatus() === 'UNAVAILABLE';
        this.sourceResults.push({
          source: sourceName,
          enabled: true,
          status: collected.length > 0 ? 'SUCCESS' : unavailable ? 'FAILED' : 'EMPTY',
          collectedCount: collected.length,
          ...source.getHttpMetrics(),
          ...(unavailable && collected.length === 0 ? { error: 'Public source unavailable, blocked, or returned an unsupported response' } : {}),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown collector error';
        console.warn(`[${sourceName}] SOURCE_FAILED`, message);
        this.sourceResults.push({ source: sourceName, status: 'FAILED', collectedCount: 0, error: message });
      }
    }

    for (const configured of publicSources) {
      if (!configured.enabled) {
        console.warn(`[${configured.id}] SOURCE_DISABLED ${configured.note || 'Disabled in source configuration'}`);
        this.sourceResults.push({
          source: configured.id,
          enabled: false,
          status: 'FAILED',
          collectedCount: 0,
          error: configured.note || 'Disabled in source configuration',
        });
        continue;
      }

      const source = this.configuredAdapters.get(configured.id);
      if (!source) {
        throw new Error(`Missing adapter for enabled collector source ${configured.id}`);
      }
      try {
        const collected = await source.collect();
        items.push(...collected);
        const unavailable = source.getLastRunStatus() === 'UNAVAILABLE';
        this.sourceResults.push({
          source: configured.id,
          enabled: true,
          status: collected.length > 0 ? 'SUCCESS' : unavailable ? 'FAILED' : 'EMPTY',
          collectedCount: collected.length,
          ...source.getHttpMetrics(),
          ...(unavailable && collected.length === 0 ? { error: 'Public source unavailable or returned an unsupported response' } : {}),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown collector error';
        console.error(`[${configured.id}] SOURCE_FAILED`, message);
        this.sourceResults.push({ source: configured.id, status: 'FAILED', collectedCount: 0, error: message });
      }
    }
    return items;
  }

  getSourceResults() {
    return this.sourceResults;
  }
}
