import { AiScore, EntityType, Severity, VoteType } from '@prisma/client';

export const DEMO_MARKER = '[DEMO]';

export const DEMO_USERS = [
  { fullName: 'Nguyễn Minh An', username: 'demo_nguyen_minh_an', email: 'demo.nguyen.minh.an@scamcheck.test' },
  { fullName: 'Trần Gia Huy', username: 'demo_tran_gia_huy', email: 'demo.tran.gia.huy@scamcheck.test' },
  { fullName: 'Lê Thảo Vy', username: 'demo_le_thao_vy', email: 'demo.le.thao.vy@scamcheck.test' },
  { fullName: 'Phạm Quốc Bảo', username: 'demo_pham_quoc_bao', email: 'demo.pham.quoc.bao@scamcheck.test' },
  { fullName: 'Võ Ngọc Mai', username: 'demo_vo_ngoc_mai', email: 'demo.vo.ngoc.mai@scamcheck.test' },
  { fullName: 'Đặng Nhật Minh', username: 'demo_dang_nhat_minh', email: 'demo.dang.nhat.minh@scamcheck.test' },
  { fullName: 'Bùi Khánh Linh', username: 'demo_bui_khanh_linh', email: 'demo.bui.khanh.linh@scamcheck.test' },
  { fullName: 'Hoàng Anh Tú', username: 'demo_hoang_anh_tu', email: 'demo.hoang.anh.tu@scamcheck.test' },
  { fullName: 'Đỗ Thanh Hà', username: 'demo_do_thanh_ha', email: 'demo.do.thanh.ha@scamcheck.test' },
  { fullName: 'Ngô Đức Long', username: 'demo_ngo_duc_long', email: 'demo.ngo.duc.long@scamcheck.test' },
  { fullName: 'Dương Mai Phương', username: 'demo_duong_mai_phuong', email: 'demo.duong.mai.phuong@scamcheck.test' },
  { fullName: 'Lý Hoàng Nam', username: 'demo_ly_hoang_nam', email: 'demo.ly.hoang.nam@scamcheck.test' },
  { fullName: 'Đinh Bảo Ngọc', username: 'demo_dinh_bao_ngoc', email: 'demo.dinh.bao.ngoc@scamcheck.test' },
  { fullName: 'Vũ Hải Đăng', username: 'demo_vu_hai_dang', email: 'demo.vu.hai.dang@scamcheck.test' },
  { fullName: 'Cao Thu Trang', username: 'demo_cao_thu_trang', email: 'demo.cao.thu.trang@scamcheck.test' },
  { fullName: 'Mai Phúc An', username: 'demo_mai_phuc_an', email: 'demo.mai.phuc.an@scamcheck.test' },
  { fullName: 'Hồ Quỳnh Chi', username: 'demo_ho_quynh_chi', email: 'demo.ho.quynh.chi@scamcheck.test' },
  { fullName: 'Phan Tuấn Kiệt', username: 'demo_phan_tuan_kiet', email: 'demo.phan.tuan.kiet@scamcheck.test' },
  { fullName: 'Trịnh Khả Hân', username: 'demo_trinh_kha_han', email: 'demo.trinh.kha.han@scamcheck.test' },
  { fullName: 'Nguyễn Thành Đạt', username: 'demo_nguyen_thanh_dat', email: 'demo.nguyen.thanh.dat@scamcheck.test' },
] as const;

const demoEntityDefinitions = [
  ...Array.from({ length: 10 }, (_, index) => ({
    type: EntityType.PHONE,
    value: `09••••••${String(index + 1).padStart(2, '0')}`,
    title: `PHONE mô phỏng #${String(index + 1).padStart(2, '0')}`,
  })),
  ...Array.from({ length: 10 }, (_, index) => ({
    type: EntityType.BANK,
    value: `DEMO-BANK-${String(index + 1).padStart(4, '0')}`,
    title: `BANK mô phỏng #${String(index + 1).padStart(2, '0')}`,
  })),
  ...Array.from({ length: 10 }, (_, index) => ({
    type: EntityType.EMAIL,
    value: `demo.sender${String(index + 1).padStart(2, '0')}@example.test`,
    title: `EMAIL mô phỏng #${String(index + 1).padStart(2, '0')}`,
  })),
];

export const DEMO_ENTITIES = demoEntityDefinitions.map((entity, index) => ({
  ...entity,
  title: `${DEMO_MARKER} ${entity.title}`,
  description: `${DEMO_MARKER} Đây là dữ liệu giả lập để minh họa giao diện SCAMCHECK. Không phải cáo buộc về cá nhân/tổ chức thật và không phải cảnh báo đã được xác minh.`,
  severity: [Severity.HIGH, Severity.MEDIUM, Severity.LOW][index % 3],
  createdAt: new Date(Date.UTC(2026, 9, 26, 12) - index * 30 * 60 * 1000),
}));

const votePatterns: VoteType[][] = [
  Array(12).fill(VoteType.SCAM),
  [],
  Array(12).fill(VoteType.SAFE),
  Array(12).fill(VoteType.UNKNOWN),
  [VoteType.SCAM, VoteType.SAFE, VoteType.UNKNOWN, VoteType.SCAM, VoteType.SAFE, VoteType.UNKNOWN, VoteType.SCAM, VoteType.SAFE, VoteType.UNKNOWN, VoteType.SCAM, VoteType.SAFE, VoteType.UNKNOWN],
  [VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SAFE, VoteType.SAFE, VoteType.SAFE, VoteType.SAFE, VoteType.UNKNOWN, VoteType.UNKNOWN],
  [VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SCAM, VoteType.SAFE, VoteType.SAFE, VoteType.UNKNOWN],
  [VoteType.SAFE, VoteType.SAFE, VoteType.SAFE, VoteType.SAFE, VoteType.SAFE, VoteType.SAFE, VoteType.SCAM, VoteType.SCAM, VoteType.UNKNOWN],
  [VoteType.UNKNOWN, VoteType.UNKNOWN, VoteType.UNKNOWN, VoteType.UNKNOWN, VoteType.UNKNOWN, VoteType.UNKNOWN, VoteType.SCAM, VoteType.SCAM, VoteType.SAFE],
  [],
];

export const DEMO_VOTES = DEMO_ENTITIES.map((entity, entityIndex) => ({
  entity,
  votes: votePatterns[entityIndex % votePatterns.length].map((voteType, voteIndex) => ({
    userIndex: (voteIndex + entityIndex) % DEMO_USERS.length,
    voteType,
  })),
}));

export const DEMO_COMMENTS = DEMO_ENTITIES.flatMap((entity, entityIndex) => [
  {
    entity,
    userIndex: (entityIndex * 2) % DEMO_USERS.length,
    content: `${DEMO_MARKER} Đây là dữ liệu minh họa để kiểm tra tính năng cảnh báo (#${entityIndex + 1}).`,
  },
  {
    entity,
    userIndex: (entityIndex * 2 + 1) % DEMO_USERS.length,
    content: `${DEMO_MARKER} Cần thêm bằng chứng giả lập trước khi đưa ra kết luận; nội dung này không mô tả giao dịch thật (#${entityIndex + 1}).`,
  },
]);

export const DEMO_REPLIES = DEMO_COMMENTS.filter((_, index) => index % 2 === 0).map((comment, index) => ({
  ...comment,
  replyUserIndex: (index + 7) % DEMO_USERS.length,
  replyContent: `${DEMO_MARKER} Trả lời mẫu để kiểm tra luồng phản hồi; đây không phải trải nghiệm người dùng thật.`,
}));

export const DEMO_AI_DATA = Array.from({ length: 5 }, (_, index) => ({
  type: EntityType.EMAIL,
  value: `demo.ai${String(index + 1).padStart(2, '0')}@example.test`,
  content: `${DEMO_MARKER} Dữ liệu AI giả lập #${index + 1}, chỉ phục vụ kiểm tra hàng đợi quản trị.`,
  source: 'DEMO',
  sourceUrl: null,
  aiScore: [AiScore.HIGH, AiScore.MEDIUM, AiScore.LOW][index % 3],
  collectedAt: new Date(Date.UTC(2026, 9, 26, 8) - index * 60 * 60 * 1000),
}));
