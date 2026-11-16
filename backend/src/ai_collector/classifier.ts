import { AiAnalysis, ClassifiedSignal, ExtractedSignal, ScamType } from './types';

const scamKeywords = [
  'canh bao',
  'lua dao',
  'scam',
  'gia danh',
  'mao danh',
  'gia mao',
  'yeu cau chuyen tien',
  'chuyen tien truoc',
  'mat tien',
  'chiem doat',
  'boc phot',
  'to cao',
  'link gia',
  'tai khoan gia',
  'phishing',
  'yeu cau otp',
  'cung cap otp',
  'yeu cau nhap mat khau',
  'dau tu lua dao',
  'tuyen dung lua dao',
  'trung thuong gia',
  'nhieu nguoi canh bao',
];

const irrelevantKeywords = [
  'changed my phone',
  'my phone number',
  'new phone number',
  'so dien thoai moi',
  'lien he',
  'contact me',
  'contact us',
  'email ho tro',
  'hotline',
  'phong van hanh',
  'phong kinh doanh',
  'cham soc khach hang',
  'customer support',
  'support email',
];

const officialContactKeywords = [
  'tong dai',
  'ttcskh',
  'xac minh giao dich',
  'so dien thoai xac minh',
  'hotline',
  'cham soc khach hang',
  'customer support',
];

const directScamKeywords = [
  'gia danh',
  'mao danh',
  'gia mao',
  'yeu cau chuyen tien',
  'chuyen tien truoc',
  'mat tien',
  'chiem doat',
  'phishing',
  'yeu cau otp',
  'cung cap otp',
  'link gia',
  'tai khoan gia',
];

const analysisRules: { type: ScamType; reason: string; keywords: string[] }[] = [
  { type: 'BANK_IMPERSONATION', reason: 'Giả danh nhân viên ngân hàng', keywords: ['gia danh nhan vien ngan hang', 'nhan vien ngan hang'] },
  { type: 'POLICE_IMPERSONATION', reason: 'Giả danh công an hoặc cơ quan chức năng', keywords: ['gia danh cong an', 'cong an', 'co quan chuc nang'] },
  { type: 'INVESTMENT_SCAM', reason: 'Mời đầu tư với dấu hiệu đáng ngờ', keywords: ['dau tu', 'loi nhuan cao', 'bao loi'] },
  { type: 'JOB_SCAM', reason: 'Tuyển dụng và yêu cầu chuyển tiền trước', keywords: ['tuyen cong tac vien', 'tuyen dung', 'viec lam', 'chuyen tien truoc', 'phi tham gia'] },
  { type: 'SHOPPING_SCAM', reason: 'Giao dịch mua bán có dấu hiệu đáng ngờ', keywords: ['mua hang', 'ban hang', 'dat coc', 'shop online'] },
  { type: 'PRIZE_SCAM', reason: 'Thông báo trúng thưởng bất thường', keywords: ['trung thuong', 'nhan qua', 'qua tang mien phi'] },
  { type: 'PHISHING', reason: 'Dẫn tới liên kết yêu cầu thông tin nhạy cảm', keywords: ['link', 'duong dan', 'nhap mat khau', 'nhap thong tin', 'ma otp'] },
  { type: 'ROMANCE_SCAM', reason: 'Lợi dụng mối quan hệ tình cảm để yêu cầu tiền', keywords: ['hen ho', 'tinh cam', 'nguoi yeu', 'chuyen tien'] },
  { type: 'SMS_SCAM', reason: 'Tin nhắn có nội dung lừa đảo', keywords: ['tin nhan', 'sms'] },
];

function fold(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function containsKeyword(text: string, keyword: string) {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`).test(text);
}

function evidenceSnippet(context: string, keyword: string) {
  const foldedContext = fold(context);
  const index = foldedContext.indexOf(keyword);
  if (index < 0) return null;
  const start = Math.max(0, index - 24);
  const end = Math.min(context.length, index + keyword.length + 48);
  return `...${context.slice(start, end).trim()}...`;
}

function genericReasons(scamHits: string[]) {
  const reasons: string[] = [];
  if (scamHits.some((hit) => ['canh bao', 'lua dao', 'scam', 'nhieu nguoi canh bao', 'boc phot', 'to cao'].includes(hit))) {
    reasons.push('Ngữ cảnh có cảnh báo lừa đảo');
  }
  if (scamHits.some((hit) => ['gia danh', 'mao danh', 'gia mao', 'tai khoan gia'].includes(hit))) {
    reasons.push('Có dấu hiệu giả mạo hoặc mạo danh');
  }
  if (scamHits.some((hit) => ['yeu cau chuyen tien', 'chuyen tien truoc'].includes(hit))) {
    reasons.push('Có yêu cầu chuyển tiền đáng ngờ');
  }
  if (scamHits.some((hit) => ['link gia', 'phishing', 'yeu cau nhap mat khau'].includes(hit))) {
    reasons.push('Có dấu hiệu liên kết giả hoặc phishing');
  }
  if (scamHits.some((hit) => ['yeu cau otp', 'cung cap otp'].includes(hit))) {
    reasons.push('Yêu cầu cung cấp OTP');
  }
  if (scamHits.some((hit) => ['mat tien', 'chiem doat'].includes(hit))) {
    reasons.push('Có dấu hiệu chiếm đoạt tài sản');
  }
  return reasons;
}

function analyzeContext(signal: ExtractedSignal, text: string, scamHits: string[]): AiAnalysis | null {
  if (scamHits.length === 0) return null;

  const matchedRules = analysisRules
    .map((rule) => ({ rule, matchedKeywords: rule.keywords.filter((keyword) => containsKeyword(text, keyword)) }))
    .filter(({ matchedKeywords }) => matchedKeywords.length > 0);

  const reasons = [...matchedRules.map(({ rule }) => rule.reason), ...genericReasons(scamHits)];
  const evidenceSnippets = [...matchedRules
    .flatMap(({ matchedKeywords }) => matchedKeywords.map((keyword) => evidenceSnippet(signal.context, keyword)))
    .filter((snippet): snippet is string => Boolean(snippet)),
  ...scamHits.map((keyword) => evidenceSnippet(signal.context, keyword)).filter((snippet): snippet is string => Boolean(snippet))];
  const scamType = matchedRules[0]?.rule.type || 'OTHER';
  const uniqueReasons = Array.from(new Set(reasons));

  return {
    scamType,
    reasons: uniqueReasons,
    evidenceSnippets: Array.from(new Set(evidenceSnippets)).slice(0, 5),
    confidence: Math.min(100, 65 + uniqueReasons.length * 10 + Math.min(15, scamHits.length * 5)),
  };
}

function localContextText(signal: ExtractedSignal) {
  const context = fold(signal.context);
  const entityValue = fold(signal.value);
  return entityValue ? context.split(entityValue).join(' entity ') : context;
}

export function classifySignals(signals: ExtractedSignal[]): ClassifiedSignal[] {
  return signals.map((signal) => {
    // Relevance is intentionally based only on the local entity context. The
    // rest of the page may contain unrelated warnings, navigation, or contact
    // details and must not make this entity look suspicious.
    const text = localContextText(signal);
    const scamHits = scamKeywords.filter((keyword) => containsKeyword(text, keyword));
    const irrelevantHits = irrelevantKeywords.filter((keyword) => containsKeyword(text, keyword));
    const officialContactHits = officialContactKeywords.filter((keyword) => containsKeyword(text, keyword));
    const directScamHits = directScamKeywords.filter((keyword) => containsKeyword(text, keyword));
    const aiAnalysis = analyzeContext(signal, text, scamHits);

    if (officialContactHits.length > 0 && directScamHits.length === 0) {
      return { ...signal, classification: 'IRRELEVANT', reasons: [], aiAnalysis: null };
    }

    if (irrelevantHits.length > 0 && scamHits.length === 0) {
      return { ...signal, classification: 'IRRELEVANT', reasons: [], aiAnalysis: null };
    }

    if (scamHits.length > 0 && aiAnalysis && aiAnalysis.reasons.length > 0) {
      return { ...signal, classification: 'RELEVANT', reasons: aiAnalysis?.reasons || [], aiAnalysis };
    }

    return { ...signal, classification: 'UNCERTAIN', reasons: [], aiAnalysis: null };
  });
}
