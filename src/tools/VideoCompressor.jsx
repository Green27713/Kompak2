import { useState, useRef, useCallback, useMemo } from "react";
import { compressVideo, qualityToBitrate } from "../utils/videoCodecs";

const ACCEPTED = ["video/mp4", "video/quicktime", "video/webm"];
const ACCEPTED_EXT = ".mp4,.mov,.webm";
const MAX_FILE_MB = 500;

const RESOLUTIONS = [
  { label: "Original", value: "original" },
  { label: "1080p", value: "1920x1080" },
  { label: "720p", value: "1280x720" },
  { label: "480p", value: "854x480" },
];

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function formatBitrate(bps) {
  if (bps >= 1_000_000) return (bps / 1_000_000).toFixed(1) + " Mbps";
  return Math.round(bps / 1000) + " kbps";
}

export default function VideoCompressor() {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState(null);

  const [quality, setQuality] = useState(50);
  const [resolution, setResolution] = useState("original");

  const [status, setStatus] = useState("idle"); // idle | compressing | done | error
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState(null);

  const cancelledRef = useRef(false);
  const inputRef = useRef(null);

  const originalVideoUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file]
  );

  function pickFile(f) {
    if (!ACCEPTED.includes(f.type)) {
      setFileError("Only MP4, MOV, and WebM files are supported.");
      return;
    }
    const sizeMB = f.size / (1024 * 1024);
    if (sizeMB > MAX_FILE_MB) {
      setFileError(`File too large (${sizeMB.toFixed(0)} MB). Max is ${MAX_FILE_MB} MB.`);
      return;
    }
    setFileError(null);
    setFile(f);
    setResult(null);
    setStatus("idle");
    setProgress(0);
    setErrorMsg("");
  }

  function onDragOver(e) { e.preventDefault(); setDragging(true); }
  function onDragLeave(e) { e.preventDefault(); setDragging(false); }
  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) pickFile(f);
  }
  function onInputChange(e) {
    const f = e.target.files?.[0];
    if (f) pickFile(f);
  }

  const handleCompress = useCallback(async () => {
    if (!file) return;
    cancelledRef.current = false;
    setStatus("compressing");
    setProgress(0);
    setResult(null);
    setErrorMsg("");

    try {
      const out = await compressVideo(file, {
        quality,
        resolution,
        onProgress: (p) => setProgress(p),
        isCancelled: () => cancelledRef.current,
      });
      if (cancelledRef.current) {
        setStatus("idle");
        return;
      }
      setResult(out);
      setStatus("done");
    } catch (err) {
      console.error(err);
      setErrorMsg(err?.message ?? "Compression failed.");
      setStatus("error");
    }
  }, [file, quality, resolution]);

  function handleCancel() {
    cancelledRef.current = true;
    setStatus("idle");
    setProgress(0);
  }

  function handleDownload() {
    if (!result) return;
    const ext = result.mimeType.includes("mp4") ? "mp4" : "webm";
    const a = document.createElement("a");
    a.href = result.url;
    a.download = `compressed.${ext}`;
    a.click();
  }

  function handleReset() {
    cancelledRef.current = true;
    setFile(null);
    setResult(null);
    setStatus("idle");
    setProgress(0);
    setErrorMsg("");
    setFileError(null);
  }

  const isCompressing = status === "compressing";
  const saved =
    result && file
      ? Math.max(0, Math.round((1 - result.sizeBytes / file.size) * 100))
      : null;

  return (
    <div className="vc-root">
      {!file ? (
        <div
          className={`dropzone${dragging ? " dropzone--active" : ""}`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
          aria-label="Upload video"
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_EXT}
            style={{ display: "none" }}
            onChange={onInputChange}
          />
          <div className="dropzone__icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="23 7 16 12 23 17 23 7" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </div>
          <p className="dropzone__title">
            {dragging ? "Drop it here" : "Drop a video or click to browse"}
          </p>
          <p className="dropzone__hint">MP4, MOV, WebM · max {MAX_FILE_MB} MB</p>
          {fileError && <p className="dropzone__error">{fileError}</p>}
        </div>
      ) : (
        <div className="workspace">
          <div className="controls-bar vc-controls">
            <div className="vc-control-group">
              <label className="quality-label" htmlFor="vc-quality">
                Quality
                <span className="quality-value">{quality}</span>
                <span className="vc-bitrate-hint">≈ {formatBitrate(qualityToBitrate(quality))}</span>
              </label>
              <input
                id="vc-quality"
                type="range"
                min={1}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="quality-range"
                disabled={isCompressing}
              />
              <div className="quality-ticks">
                <span>Smaller file</span>
                <span>Better quality</span>
              </div>
            </div>

            <div className="vc-control-group vc-control-group--narrow">
              <label className="quality-label" htmlFor="vc-res">Resolution</label>
              <select
                id="vc-res"
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                className="vc-select"
                disabled={isCompressing}
              >
                {RESOLUTIONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <div className="actions">
              <button className="btn btn-secondary" onClick={handleReset}>
                New Video
              </button>
              {isCompressing ? (
                <button className="btn btn-secondary" onClick={handleCancel}>
                  Cancel
                </button>
              ) : (
                <button className="btn btn-primary" onClick={handleCompress}>
                  Compress Video
                </button>
              )}
              {status === "done" && (
                <button className="btn btn-primary" onClick={handleDownload}>
                  Download
                </button>
              )}
            </div>
          </div>

          {isCompressing && (
            <div className="vc-progress-wrap">
              <div className="vc-progress-bar">
                <div
                  className="vc-progress-fill"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <p className="vc-progress-label">
                Compressing… {Math.round(progress * 100)}%
                <span className="vc-realtime-note"> · processes in real time</span>
              </p>
            </div>
          )}

          {status === "error" && (
            <div className="vc-error-box">{errorMsg}</div>
          )}

          <div className="preview-grid">
            <div className="preview-card">
              <div className="preview-card__label">Original</div>
              <div className="preview-card__img-wrap">
                <video src={originalVideoUrl} controls className="vc-video" />
              </div>
              <div className="preview-card__meta">
                <span>{formatBytes(file.size)}</span>
                <span className="vc-filename">{file.name}</span>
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
                {isCompressing ? (
                  <div className="vc-compressing-state">
                    <div className="preview-card__spinner" />
                    <p className="vc-compressing-hint">Encoding…</p>
                  </div>
                ) : result ? (
                  <video src={result.url} controls className="vc-video" />
                ) : (
                  <div className="preview-card__placeholder">
                    Hit "Compress Video" to start
                  </div>
                )}
              </div>
              <div className="preview-card__meta">
                <span>{result ? formatBytes(result.sizeBytes) : "—"}</span>
                <span />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
