/**
 * Browser-native video compression using MediaRecorder + captureStream.
 *
 * No SharedArrayBuffer, no cross-origin isolation, no WASM required.
 * Works in any browser context including sandboxed iframes.
 *
 * Trade-off: compression runs in real-time (same duration as the video).
 */

/**
 * Map a quality value (1–100) to a video bitrate in bits per second.
 * Uses an exponential scale so small quality changes at the high end
 * still produce meaningful file size differences.
 *
 * quality=1  → ~100 kbps
 * quality=50 → ~1 Mbps
 * quality=100 → ~10 Mbps
 */
export function qualityToBitrate(quality) {
  return Math.round(100_000 * Math.pow(100, quality / 100));
}

/**
 * Pick the best supported WebM MIME type for MediaRecorder.
 */
function bestMimeType() {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";
}

/**
 * Parse a resolution string like "1280x720" into { width, height }.
 * Returns null for "original".
 */
function parseResolution(res) {
  if (!res || res === "original") return null;
  const [w, h] = res.split("x").map(Number);
  return { width: w, height: h };
}

/**
 * Compress a video file using browser-native APIs.
 *
 * @param {File} file
 * @param {object} opts
 * @param {number} opts.quality          1–100 (higher = better quality, larger file)
 * @param {string} opts.resolution       "original" | "1920x1080" | "1280x720" | "854x480"
 * @param {(progress: number) => void} [opts.onProgress]  0–1 as video plays
 * @param {() => boolean} [opts.isCancelled]
 * @returns {Promise<{ url: string; sizeBytes: number; mimeType: string }>}
 */
export function compressVideo(file, { quality, resolution, onProgress, isCancelled }) {
  return new Promise((resolve, reject) => {
    const videoBitsPerSecond = qualityToBitrate(quality);
    const targetRes = parseResolution(resolution);
    const mimeType = bestMimeType();
    const chunks = [];

    // ── Set up the source video element ──────────────────────────────────
    const video = document.createElement("video");
    video.src = URL.createObjectURL(file);
    video.muted = true; // prevent audio bleed through speakers
    video.playsInline = true;
    video.preload = "auto";

    video.onerror = () => reject(new Error("Failed to load video file."));

    video.onloadedmetadata = () => {
      const srcW = video.videoWidth;
      const srcH = video.videoHeight;
      const outW = targetRes ? Math.min(targetRes.width, srcW) : srcW;
      const outH = targetRes ? Math.round(outW * srcH / srcW) : srcH;

      // ── Build the stream we'll record ──────────────────────────────────
      let recordStream;

      if (!targetRes || (outW === srcW && outH === srcH)) {
        // No resize needed — capture directly from the video element
        // (includes audio track automatically)
        recordStream = video.captureStream();
      } else {
        // Resize via canvas (video track only, then splice in audio)
        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");

        const canvasStream = canvas.captureStream(30);

        // Copy audio tracks from the original video
        const originalStream = video.captureStream();
        originalStream.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
        recordStream = canvasStream;

        // Draw each frame
        function drawFrame() {
          if (video.ended || video.paused) return;
          ctx.drawImage(video, 0, 0, outW, outH);
          requestAnimationFrame(drawFrame);
        }
        video.addEventListener("play", drawFrame, { once: true });
      }

      // ── Set up MediaRecorder ───────────────────────────────────────────
      let recorder;
      try {
        recorder = new MediaRecorder(recordStream, { mimeType, videoBitsPerSecond });
      } catch (err) {
        reject(new Error("MediaRecorder not supported: " + err.message));
        return;
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onerror = (e) => {
        reject(new Error("Recording error: " + (e.error?.message ?? "unknown")));
      };

      recorder.onstop = () => {
        URL.revokeObjectURL(video.src);
        const blob = new Blob(chunks, { type: mimeType });
        resolve({ url: URL.createObjectURL(blob), sizeBytes: blob.size, mimeType });
      };

      // ── Progress tracking ──────────────────────────────────────────────
      const onTimeUpdate = () => {
        if (isCancelled?.()) {
          recorder.stop();
          video.pause();
          return;
        }
        if (video.duration > 0) {
          onProgress?.(video.currentTime / video.duration);
        }
      };
      video.addEventListener("timeupdate", onTimeUpdate);

      video.addEventListener("ended", () => {
        video.removeEventListener("timeupdate", onTimeUpdate);
        // Small delay so the last chunk is flushed
        setTimeout(() => recorder.stop(), 300);
      });

      // ── Start ──────────────────────────────────────────────────────────
      recorder.start(500);
      video.play().catch(reject);
    };
  });
}
