export type PublicSourceKind = 'rss' | 'sitemap';

export interface PublicSourceConfig {
  id: string;
  name: string;
  kind: PublicSourceKind;
  url: string;
  enabled: boolean;
  maxPages: number;
  includePattern?: string;
  note?: string;
}

export interface LegacySourceConfig {
  id: string;
  enabled: boolean;
  note?: string;
}

export const legacySources: LegacySourceConfig[] = [
  { id: 'SCAM_VN', enabled: true },
  { id: 'AN_TOAN_THONG_TIN', enabled: false, note: 'Không truy cập được (lỗi kết nối DNS/TLS trong lượt kiểm tra 2026-11-17).' },
  { id: 'VTRUST', enabled: true },
  { id: 'CHECKADUYTIN', enabled: true },
  { id: 'CHONG_LUA_DAO_247', enabled: false, note: 'Không truy cập được (lỗi kết nối trong lượt kiểm tra 2026-11-17).' },
  { id: 'TIN_NHIEM_MANG', enabled: false, note: 'robots.txt giới hạn mục đích sử dụng ở use=reference; tắt để không đưa nội dung vào quy trình phân tích.' },
  { id: 'TRA_CUU_SO', enabled: true },
  { id: 'TRA_CUU_SO_LA', enabled: true },
  { id: 'TRA_CUU_SDT', enabled: false, note: 'Không truy cập được (lỗi kết nối trong lượt kiểm tra 2026-11-17).' },
  { id: 'ONE_TOUCH', enabled: true },
];

export const publicSources: PublicSourceConfig[] = [
  { id: 'BO_CONG_AN', name: 'Bộ Công an', kind: 'rss', url: 'https://bocongan.gov.vn/api/rss/36.xml', enabled: true, maxPages: 40 },
  { id: 'VNEXPRESS', name: 'VnExpress Pháp luật', kind: 'rss', url: 'https://vnexpress.net/rss/phap-luat.rss', enabled: true, maxPages: 40 },
  { id: 'TUOI_TRE', name: 'Tuổi Trẻ', kind: 'sitemap', url: 'https://tuoitre.vn/sitemaps/latest-news.rss', enabled: true, maxPages: 40 },
  { id: 'THANH_NIEN', name: 'Thanh Niên', kind: 'rss', url: 'https://thanhnien.vn/rss/home.rss', enabled: true, maxPages: 40 },
  { id: 'DAN_TRI', name: 'Dân trí', kind: 'rss', url: 'https://dantri.com.vn/rss/home.rss', enabled: true, maxPages: 40 },
  { id: 'VIETNAMNET', name: 'VietnamNet', kind: 'sitemap', url: 'https://vietnamnet.vn/sitemap-news.xml', enabled: true, maxPages: 30 },
  { id: 'CONG_AN_NHAN_DAN', name: 'Công an nhân dân', kind: 'sitemap', url: 'https://cand.vn/sitemaps/google-news.xml', enabled: false, maxPages: 30, note: 'robots.txt và sitemap truy cập được qua kiểm tra web, nhưng collector runtime từ chối phản hồi robots.txt; tắt đến khi xác minh lại.' },
  { id: 'BAO_PHAP_LUAT', name: 'Báo Pháp luật', kind: 'sitemap', url: 'https://baophapluat.vn/sitemaps/latest-articles.xml', enabled: true, maxPages: 30 },
  { id: 'BAO_DA_NANG', name: 'Báo Đà Nẵng', kind: 'sitemap', url: 'https://baodanang.vn/sitemap-news.xml', enabled: true, maxPages: 30 },
  { id: 'TIEN_PHONG', name: 'Tiền Phong', kind: 'sitemap', url: 'https://tienphong.vn/sitemaps/daily-news.xml', enabled: true, maxPages: 30 },
  { id: 'VIETCOMBANK', name: 'Vietcombank cảnh báo', kind: 'sitemap', url: 'https://www.vietcombank.com.vn/sitemap.xml', enabled: true, maxPages: 20, includePattern: 'canh-bao|lua-dao|gia-mao|bao-mat|phishing' },
  { id: 'BIDV', name: 'BIDV cảnh báo', kind: 'sitemap', url: 'https://bidv.com.vn/sitemap.xml', enabled: true, maxPages: 20, includePattern: 'canh-bao|lua-dao|gia-mao|bao-mat|phishing' },
  { id: 'TECHCOMBANK', name: 'Techcombank thông tin', kind: 'sitemap', url: 'https://techcombank.com/vn.sitemap.vi-thong-tin-sitemap.xml', enabled: true, maxPages: 20, includePattern: 'canh-bao|lua-dao|gia-mao|bao-mat|phishing|thong-bao' },
  { id: 'ACB', name: 'ACB cảnh báo', kind: 'sitemap', url: 'https://acb.com.vn/sitemap-0.xml', enabled: true, maxPages: 20, includePattern: 'canh-bao|lua-dao|gia-mao|bao-mat|phishing' },
  { id: 'KHONG_GIAN_MANG', name: 'Không gian mạng quốc gia', kind: 'rss', url: 'https://khonggianmang.vn/rss', enabled: false, maxPages: 20, note: 'DNS không phân giải được khi kiểm tra robots.txt; chưa có RSS xác nhận.' },
  { id: 'NCSC', name: 'NCSC', kind: 'rss', url: 'https://ncsc.gov.vn/rss', enabled: false, maxPages: 20, note: 'robots.txt lỗi kết nối DNS/TLS; chưa xác nhận nguồn RSS.' },
  { id: 'CHONG_LUA_DAO', name: 'Chống Lừa Đảo', kind: 'sitemap', url: 'https://chongluadao.vn/sitemap.xml', enabled: false, maxPages: 20, note: 'robots.txt cho phép truy cập nhưng sitemap.xml trả 404; trang chủ cần JavaScript.' },
  { id: 'CONG_AN_DA_NANG', name: 'Công an Đà Nẵng', kind: 'sitemap', url: 'https://congan.danang.gov.vn/sitemap.xml', enabled: false, maxPages: 20, note: 'robots.txt và trang chủ trả về nội dung logo thay vì tài liệu nguồn.' },
  { id: 'CONG_AN_HA_NOI', name: 'Công an Hà Nội', kind: 'sitemap', url: 'https://congan.hanoi.gov.vn/sitemap.xml', enabled: false, maxPages: 20, note: 'robots.txt không khai báo sitemap; chưa xác nhận feed cảnh báo công khai.' },
  { id: 'CONG_AN_TPHCM', name: 'Công an TP.HCM', kind: 'sitemap', url: 'https://congan.hochiminhcity.gov.vn/sitemap.xml', enabled: false, maxPages: 20, note: 'Sitemap cũ trỏ vào /wps/portal; robots.txt cấm đường dẫn này.' },
  { id: 'MB_BANK', name: 'MB cảnh báo', kind: 'sitemap', url: 'https://www.mbbank.com.vn/post-vi-sitemap.xml', enabled: true, maxPages: 20, includePattern: 'canh-bao|lua-dao|gia-mao|bao-mat|phishing|thong-bao' },
  { id: 'VPBANK', name: 'VPBank cảnh báo', kind: 'sitemap', url: 'https://www.vpbank.com.vn/sitemap.xml', enabled: false, maxPages: 20, note: 'robots.txt cấm /bai-viet/; chưa xác minh feed cảnh báo nằm ngoài đường dẫn bị cấm.' },
  { id: 'LAO_DONG', name: 'Lao Động', kind: 'sitemap', url: 'https://laodong.vn/sitemap.xml', enabled: false, maxPages: 20, note: 'robots.txt và sitemap trả thử thách JavaScript/cookie.' },
];
