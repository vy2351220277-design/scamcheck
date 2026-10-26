import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { reportsApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ImageUpload, { PreviewFile, uploadEvidenceFiles } from '../components/ImageUpload';
import { getErrorMessage } from '../utils/helpers';
import {
  createReportPayload,
  getReportFieldErrors,
  ReportField,
  ReportFieldErrors,
  ReportFormValues,
  validateReportForm,
} from '../utils/reportValidation';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p className="form-field-error" id={id} role="alert">{message}</p>;
}

export default function ReportPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<ReportFormValues>({
    type: 'PHONE',
    value: '',
    title: '',
    description: '',
    severity: 'MEDIUM',
    sourceType: '',
    sourceUrl: '',
    sourceDescription: '',
  });
  const [files, setFiles] = useState<PreviewFile[]>([]);
  const [fieldErrors, setFieldErrors] = useState<ReportFieldErrors>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  if (!user) {
    return (
      <div className="report-auth-required card">
        <h1>Đăng cảnh báo</h1>
        <p>Vui lòng <a href="/login">đăng nhập</a> để gửi thông tin cảnh báo.</p>
      </div>
    );
  }

  const updateField = (field: ReportField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const validationErrors = validateReportForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setError('Vui lòng kiểm tra lại các trường được đánh dấu.');
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const response = await reportsApi.createWithEntity(createReportPayload(form));
      const { entity, report } = response.data.data;
      if (files.length > 0) {
        await uploadEvidenceFiles(entity.id, files, { reportId: report.id });
      }
      setSuccess('Đăng cảnh báo thành công! Thông tin đang chờ admin duyệt.');
      showToast('Đã gửi cảnh báo và bằng chứng', 'success');
      setTimeout(() => navigate('/'), 2000);
    } catch (err) {
      const backendFieldErrors = getReportFieldErrors(err);
      const firstFieldError = Object.values(backendFieldErrors)[0];
      const message = firstFieldError || getErrorMessage(err, 'Lỗi khi đăng cảnh báo');
      setFieldErrors(backendFieldErrors);
      setError(firstFieldError ? 'Vui lòng kiểm tra lại các trường được đánh dấu.' : message);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="report-page">
      <div className="report-heading">
        <span className="page-header-eyebrow">Đóng góp thông tin</span>
        <h1>Đăng cảnh báo lừa đảo</h1>
        <p>Thông tin sẽ được quản trị viên kiểm tra trước khi hiển thị công khai.</p>
      </div>
      <div className="card report-form-card">
        {error && <div className="alert alert-error" role="alert" id="report-error">{error}</div>}
        {success && <div className="alert alert-success" role="status">{success}</div>}

        <form onSubmit={handleSubmit} className="report-form" aria-describedby={error ? 'report-error' : undefined} noValidate>
          <section className="form-section" aria-labelledby="report-information-title">
            <div className="form-section-heading"><span>01</span><div><h2 id="report-information-title">Thông tin cảnh báo</h2><p>Nhập chính xác đối tượng và nội dung cần cảnh báo.</p></div></div>
          <div className="form-group">
            <label htmlFor="report-type">Loại thông tin</label>
            <select id="report-type" value={form.type} onChange={(e) => updateField('type', e.target.value)} aria-invalid={Boolean(fieldErrors.type)} aria-describedby={fieldErrors.type ? 'report-type-error' : undefined}>
              <option value="PHONE">Số điện thoại</option>
              <option value="BANK">Tài khoản ngân hàng</option>
              <option value="EMAIL">Email</option>
            </select>
            <FieldError id="report-type-error" message={fieldErrors.type} />
          </div>
          <div className="form-group">
            <label htmlFor="report-value">Giá trị (SĐT / STK / Email)</label>
            <input
              id="report-value"
              type="text"
              value={form.value}
              onChange={(e) => updateField('value', e.target.value)}
              aria-invalid={Boolean(fieldErrors.value)}
              aria-describedby={fieldErrors.value ? 'report-value-error' : undefined}
              required
              placeholder="VD: 0901234567"
            />
            <FieldError id="report-value-error" message={fieldErrors.value} />
          </div>
          <div className="form-group">
            <label htmlFor="report-title">Tiêu đề</label>
            <input
              id="report-title"
              type="text"
              value={form.title}
              onChange={(e) => updateField('title', e.target.value)}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'report-title-error' : undefined}
              required
              placeholder="Mô tả ngắn về vụ lừa đảo"
            />
            <FieldError id="report-title-error" message={fieldErrors.title} />
          </div>
          <div className="form-group">
            <label htmlFor="report-description">Mô tả chi tiết</label>
            <textarea
              id="report-description"
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? 'report-description-error' : undefined}
              required
              placeholder="Mô tả chi tiết cách thức lừa đảo, thời gian, số tiền..."
            />
            <FieldError id="report-description-error" message={fieldErrors.description} />
          </div>
          <div className="form-group">
            <label htmlFor="report-severity">Mức độ nghiêm trọng</label>
            <select id="report-severity" value={form.severity} onChange={(e) => updateField('severity', e.target.value)} aria-invalid={Boolean(fieldErrors.severity)} aria-describedby={fieldErrors.severity ? 'report-severity-error' : undefined}>
              <option value="LOW">Thấp</option>
              <option value="MEDIUM">Trung bình</option>
              <option value="HIGH">Cao</option>
            </select>
            <FieldError id="report-severity-error" message={fieldErrors.severity} />
          </div>
          </section>
          <section className="form-section" aria-labelledby="report-source-title">
            <div className="form-section-heading"><span>02</span><div><h2 id="report-source-title">Nguồn và bằng chứng</h2><p>Bổ sung nguồn tham khảo để hỗ trợ quá trình xác minh.</p></div></div>
          <div className="form-group">
            <label htmlFor="report-source-type">Nguồn thông tin <span className="form-optional">Không bắt buộc</span></label>
            <select id="report-source-type" value={form.sourceType} onChange={(e) => updateField('sourceType', e.target.value)} aria-invalid={Boolean(fieldErrors.sourceType)} aria-describedby={fieldErrors.sourceType ? 'report-source-type-error' : undefined}>
              <option value="">Không khai báo</option>
              <option value="FACEBOOK">Facebook</option>
              <option value="THREADS">Threads</option>
              <option value="WEBSITE">Website</option>
              <option value="USER">Người dùng cung cấp</option>
              <option value="OTHER">Khác</option>
            </select>
            <FieldError id="report-source-type-error" message={fieldErrors.sourceType} />
          </div>
          {form.sourceType && (
            <>
              <div className="form-group">
                <label htmlFor="report-source-url">Đường dẫn nguồn</label>
                <input id="report-source-url" type="url" value={form.sourceUrl} onChange={(e) => updateField('sourceUrl', e.target.value)} placeholder="https://..." aria-invalid={Boolean(fieldErrors.sourceUrl)} aria-describedby={fieldErrors.sourceUrl ? 'report-source-url-error' : undefined} />
                <FieldError id="report-source-url-error" message={fieldErrors.sourceUrl} />
              </div>
              <div className="form-group">
                <label htmlFor="report-source-description">Mô tả nguồn</label>
                <input id="report-source-description" type="text" value={form.sourceDescription} onChange={(e) => updateField('sourceDescription', e.target.value)} aria-invalid={Boolean(fieldErrors.sourceDescription)} aria-describedby={fieldErrors.sourceDescription ? 'report-source-description-error' : undefined} />
                <FieldError id="report-source-description-error" message={fieldErrors.sourceDescription} />
              </div>
            </>
          )}
          <div className="form-group">
            <label>Bằng chứng hình ảnh <span className="form-optional">Không bắt buộc</span></label>
            <ImageUpload files={files} onChange={setFiles} />
          </div>
          </section>
          <div className="report-submit-row">
          <button type="submit" className="btn btn-primary report-submit" disabled={loading}>
            {loading ? 'Đang gửi...' : 'Gửi cảnh báo'}
          </button>
          <p>Thông tin gửi lên sẽ ở trạng thái chờ duyệt.</p>
          </div>
        </form>
      </div>
    </main>
  );
}
