import { useMemo } from "react";
import { CompressedResult, formatBytes } from "./compress";

interface ImagePreviewProps {
  original: File;
  compressed: CompressedResult | null;
  loading: boolean;
}

export default function ImagePreview({
  original,
  compressed,
  loading,
}: ImagePreviewProps) {
  const originalUrl = useMemo(
    () => URL.createObjectURL(original),
    [original]
  );

  const saved = compressed
    ? Math.max(0, Math.round((1 - compressed.sizeBytes / original.size) * 100))
    : null;

  return (
    <div className="preview-grid">
      <div className="preview-card">
        <div className="preview-card__label">Original</div>
        <div className="preview-card__img-wrap">
          <img src={originalUrl} alt="Original" className="preview-card__img" />
        </div>
        <div className="preview-card__meta">
          <span>{formatBytes(original.size)}</span>
          <span>
            {compressed
              ? `${compressed.width} × ${compressed.height}px`
              : ""}
          </span>
        </div>
      </div>

      <div className="preview-card">
        <div className="preview-card__label">
          Compressed
          {saved !== null && saved > 0 && (
            <span className="preview-card__badge">−{saved}%</span>
          )}
        </div>
        <div className="preview-card__img-wrap">
          {loading ? (
            <div className="preview-card__spinner" aria-label="Compressing" />
          ) : compressed ? (
            <img
              src={compressed.dataUrl}
              alt="Compressed"
              className="preview-card__img"
            />
          ) : (
            <div className="preview-card__placeholder">—</div>
          )}
        </div>
        <div className="preview-card__meta">
          <span>{compressed ? formatBytes(compressed.sizeBytes) : "—"}</span>
          <span />
        </div>
      </div>
    </div>
  );
}
