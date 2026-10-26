import { body, param, query } from 'express-validator';

export const registerValidation = [
  body('email').isEmail().withMessage('Email không hợp lệ').normalizeEmail(),
  body('username')
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage('Username phải từ 3-30 ký tự')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username chỉ chứa chữ, số và _'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Mật khẩu phải có ít nhất 6 ký tự'),
  body('fullName').optional().trim().isLength({ max: 100 }),
];

export const loginValidation = [
  body('email').isEmail().withMessage('Email không hợp lệ').normalizeEmail(),
  body('password').notEmpty().withMessage('Mật khẩu không được để trống'),
];

export const feedValidation = [
  query('type').optional().isIn(['PHONE', 'BANK', 'EMAIL']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
];

export const trendingValidation = [
  query('sortBy').optional().isIn(['votes', 'comments', 'reports', 'latest']),
  query('type').optional().isIn(['PHONE', 'BANK', 'EMAIL']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
];

export const searchValidation = [
  query('q').trim().isLength({ min: 2 }).withMessage('Từ khóa tìm kiếm phải có ít nhất 2 ký tự'),
  query('type').optional().isIn(['PHONE', 'BANK', 'EMAIL']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
];

export const createEntityValidation = [
  body('type').isIn(['PHONE', 'BANK', 'EMAIL']).withMessage('Loại không hợp lệ'),
  body('value').trim().notEmpty().withMessage('Giá trị không được để trống'),
  body('title').trim().isLength({ min: 3, max: 200 }).withMessage('Tiêu đề phải từ 3-200 ký tự'),
  body('description').trim().isLength({ min: 10 }).withMessage('Mô tả phải có ít nhất 10 ký tự'),
  body('severity').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
];

export const voteValidation = [
  param('id').isInt({ min: 1 }),
  body('voteType').isIn(['SCAM', 'SAFE', 'UNKNOWN']).withMessage('Loại vote không hợp lệ'),
];

export const createReportValidation = [
  body('entityId').isInt({ min: 1 }),
  body('title').trim().isLength({ min: 3, max: 200 }),
  body('content').trim().isLength({ min: 10 }),
];

export const createEntityWithReportValidation = [
  body('type')
    .isIn(['PHONE', 'BANK', 'EMAIL'])
    .withMessage('Loại thông tin không hợp lệ'),
  body('value')
    .trim()
    .notEmpty()
    .withMessage('Giá trị không được để trống'),
  body('title')
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Tiêu đề phải từ 3-200 ký tự'),
  body('description')
    .trim()
    .isLength({ min: 10 })
    .withMessage('Mô tả phải có ít nhất 10 ký tự'),
  body('severity')
    .optional()
    .isIn(['LOW', 'MEDIUM', 'HIGH'])
    .withMessage('Mức độ nghiêm trọng không hợp lệ'),
  body('reportTitle')
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Tiêu đề báo cáo phải từ 3-200 ký tự'),
  body('reportContent')
    .optional()
    .trim()
    .isLength({ min: 10 })
    .withMessage('Nội dung báo cáo phải có ít nhất 10 ký tự'),
  body('sourceType')
    .optional({ values: 'falsy' })
    .isIn(['FACEBOOK', 'THREADS', 'WEBSITE', 'USER', 'OTHER'])
    .withMessage('Loại nguồn không hợp lệ'),
  body('sourceUrl')
    .optional({ values: 'falsy' })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true, require_valid_protocol: true })
    .withMessage('Đường dẫn nguồn phải là URL HTTP(S) hợp lệ'),
  body('sourceDescription')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Mô tả nguồn không được vượt quá 500 ký tự'),
];

export const createCommentValidation = [
  body('entityId').isInt({ min: 1 }),
  body('content').trim().isLength({ min: 1, max: 2000 }),
];

export const replyValidation = [
  param('id').isInt({ min: 1 }),
  body('content').trim().isLength({ min: 1, max: 2000 }),
];

export const reportCommentValidation = [
  param('id').isInt({ min: 1 }),
  body('reason').trim().isLength({ min: 5, max: 500 }),
];

export const uploadEvidenceValidation = [
  body('entityId').isInt({ min: 1 }),
  body('commentId').optional().isInt({ min: 1 }),
  body('reportId').optional().isInt({ min: 1 }),
  body('description').optional().trim().isLength({ max: 500 }),
];

export const createAiDataValidation = [
  body('type').isIn(['PHONE', 'BANK', 'EMAIL']),
  body('value').trim().notEmpty(),
  body('content').trim().isLength({ min: 10 }),
  body('source').trim().notEmpty(),
  body('sourceUrl').optional().isURL(),
  body('aiScore').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
  body('aiAnalysis').optional().isObject(),
  body('aiAnalysis.scamType').optional().isIn(['BANK_IMPERSONATION', 'POLICE_IMPERSONATION', 'INVESTMENT_SCAM', 'JOB_SCAM', 'SHOPPING_SCAM', 'PRIZE_SCAM', 'PHISHING', 'ROMANCE_SCAM', 'SMS_SCAM', 'OTHER']),
  body('aiAnalysis.reasons').optional().isArray(),
  body('aiAnalysis.reasons.*').optional().isString(),
  body('aiAnalysis.evidenceSnippets').optional().isArray(),
  body('aiAnalysis.evidenceSnippets.*').optional().isString(),
  body('aiAnalysis.confidence').optional().isInt({ min: 0, max: 100 }),
  body('collectedAt').optional().isISO8601(),
];

export const runAiCollectorValidation = [
  body('source').optional().isIn(['mock', 'website', 'facebook', 'threads', 'all']),
];

export const updateStatusValidation = [
  param('id').isInt({ min: 1 }),
  body('status').notEmpty(),
];

export const entityIdParam = [param('id').isInt({ min: 1 })];

export const paginationValidation = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
];

export const collectorIngestionValidation = [
  ...createAiDataValidation,
  body('classification').equals('RELEVANT'),
  body('aiScore').isIn(['MEDIUM', 'HIGH']),
  body('aiAnalysis').isObject(),
  body('aiAnalysis.scamType').isIn(['BANK_IMPERSONATION', 'POLICE_IMPERSONATION', 'INVESTMENT_SCAM', 'JOB_SCAM', 'SHOPPING_SCAM', 'PRIZE_SCAM', 'PHISHING', 'ROMANCE_SCAM', 'SMS_SCAM', 'OTHER']),
  body('aiAnalysis.reasons').isArray({ min: 1, max: 20 }),
  body('aiAnalysis.reasons.*').isString().trim().isLength({ min: 1, max: 500 }),
  body('aiAnalysis.evidenceSnippets').isArray({ min: 1, max: 20 }),
  body('aiAnalysis.evidenceSnippets.*').isString().trim().isLength({ min: 1, max: 1000 }),
  body('aiAnalysis.confidence').isInt({ min: 60, max: 100 }),
];
