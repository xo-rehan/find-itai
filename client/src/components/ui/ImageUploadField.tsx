import React, { useEffect, useState } from 'react';
import { ImagePlus, Trash2, AlertCircle } from 'lucide-react';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Unsupported file type. Please upload a JPEG, PNG, or WebP image.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'File size exceeds 5 MB. Please choose a smaller photograph.';
  }
  return null;
}

export function ImageUploadField({
  label = 'Item Photograph',
  helperText = 'JPEG, PNG, or WebP up to 5 MB. Gemini AI analyzes visible characteristics.',
  file,
  onChange
}: {
  label?: string;
  helperText?: string;
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    if (!selected) return;
    const validationError = validateImageFile(selected);
    if (validationError) {
      setError(validationError);
      onChange(null);
      return;
    }
    setError(null);
    onChange(selected);
  };

  return (
    <div>
      <label
        htmlFor="item-photo-input"
        className="block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <p className="mt-0.5 text-xs text-slate-500">{helperText}</p>

      {!previewUrl ? (
        <label
          htmlFor="item-photo-input"
          className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-electric-500 hover:bg-electric-50/40"
        >
          <ImagePlus className="h-8 w-8 text-electric-600" />
          <span className="mt-2 text-sm font-medium text-slate-800">
            Click to upload item photo
          </span>
          <span className="mt-1 text-xs text-slate-500">
            PNG, JPG or WEBP (max 5 MB)
          </span>
          <input
            id="item-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      ) : (
        <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <img
              src={previewUrl}
              alt="Selected item preview"
              className="h-32 w-full rounded-xl object-cover sm:w-40"
            />
            <div className="flex flex-1 flex-col justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-900">{file?.name}</p>
                <p className="text-xs text-slate-500">
                  {file ? `${(file.size / 1024).toFixed(1)} KB` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onChange(null);
                }}
                className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove photo
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-rose-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
