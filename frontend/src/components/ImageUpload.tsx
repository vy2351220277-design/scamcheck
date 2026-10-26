import { useEffect, useRef, useState } from 'react';
import { evidenceApi } from '../api';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_SIZE = Number(import.meta.env.VITE_MAX_FILE_SIZE) || 5 * 1024 * 1024;
const MAX_FILES = 5;

export interface PreviewFile {
  file: File;
  preview: string;
  id: string;
}

interface ImageUploadProps {
  files: PreviewFile[];
  onChange: (files: PreviewFile[]) => void;
  maxFiles?: number;
}

export default function ImageUpload({ files, onChange, maxFiles = MAX_FILES }: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  const [error, setError] = useState('');

  useEffect(() => { filesRef.current = files; }, [files]);
  useEffect(() => () => filesRef.current.forEach((file) => URL.revokeObjectURL(file.preview)), []);

  const addFiles = (selected: FileList | null) => {
    if (!selected) return;
    setError('');
    const newFiles: PreviewFile[] = [];

    for (const file of Array.from(selected)) {
      if (files.length + newFiles.length >= maxFiles) {
        setError(`Tối đa ${maxFiles} ảnh`);
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError('Chỉ chấp nhận JPEG, PNG, GIF, WEBP');
        continue;
      }
      if (file.size > MAX_SIZE) {
        setError(`Mỗi ảnh tối đa ${Math.max(1, Math.round(MAX_SIZE / (1024 * 1024)))}MB`);
        continue;
      }
      newFiles.push({
        file,
        preview: URL.createObjectURL(file),
        id: `${Date.now()}-${Math.random()}`,
      });
    }

    if (newFiles.length) onChange([...files, ...newFiles]);
  };

  const removeFile = (id: string) => {
    const removed = files.find((f) => f.id === id);
    if (removed) URL.revokeObjectURL(removed.preview);
    onChange(files.filter((f) => f.id !== id));
  };

  return (
    <div className="image-upload">
      <div className="image-upload-previews">
        {files.map((f) => (
          <div key={f.id} className="upload-preview">
            <img src={f.preview} alt={`Ảnh đã chọn: ${f.file.name}`} />
            <button
              type="button"
              className="upload-remove"
              onClick={() => removeFile(f.id)}
              aria-label={`Xóa ảnh ${f.file.name}`}
            >
              ×
            </button>
          </div>
        ))}
        {files.length < maxFiles && (
          <button
            type="button"
            className="upload-add"
            onClick={() => inputRef.current?.click()}
            aria-label="Thêm ảnh bằng chứng"
          >
            <svg className="upload-add-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Thêm ảnh</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {error && <p className="upload-error">{error}</p>}
      <p className="text-muted upload-hint">JPEG, PNG, GIF, WEBP — tối đa {Math.max(1, Math.round(MAX_SIZE / (1024 * 1024)))}MB/ảnh</p>
    </div>
  );
}

export async function uploadEvidenceFiles(
  entityId: number,
  files: PreviewFile[],
  options?: { reportId?: number; commentId?: number }
) {
  for (const f of files) {
    const formData = new FormData();
    formData.append('image', f.file);
    formData.append('entityId', String(entityId));
    if (options?.reportId) formData.append('reportId', String(options.reportId));
    if (options?.commentId) formData.append('commentId', String(options.commentId));
    await evidenceApi.upload(formData);
  }
}
