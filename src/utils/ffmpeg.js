import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

const CORE_BASE = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";

let ffmpegInstance = null;
let loadPromise = null;

/**
 * Returns a singleton FFmpeg instance, loading it on first call.
 * Requires cross-origin isolation (COOP + COEP headers) for SharedArrayBuffer.
 */
export async function getFFmpeg() {
  if (ffmpegInstance) return ffmpegInstance;

  if (!loadPromise) {
    loadPromise = (async () => {
      const ff = new FFmpeg();
      await ff.load({
        coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
      });
      ffmpegInstance = ff;
      return ff;
    })();
  }

  return loadPromise;
}

/**
 * Compress a video file using FFmpeg.wasm.
 *
 * @param {File} file
 * @param {Object} opts
 * @param {number} opts.crf        CRF 0–51 (lower = better quality, larger file)
 * @param {string} opts.resolution e.g. "1920x1080" or "original"
 * @param {"mp4"|"webm"} opts.outputFormat
 * @param {(p: number) => void} [opts.onProgress]  0–1
 */
export async function compressVideo(file, { crf, resolution, outputFormat, onProgress }) {
  const ff = await getFFmpeg();

  const progressHandler = onProgress
    ? ({ progress }) => onProgress(Math.min(Math.max(progress, 0), 1))
    : null;

  if (progressHandler) ff.on("progress", progressHandler);

  const inputExt = getExt(file.name) || ".mp4";
  const inputName = `input${inputExt}`;
  const outputExt = outputFormat === "webm" ? "webm" : "mp4";
  const outputName = `output.${outputExt}`;

  try {
    await ff.writeFile(inputName, await fetchFile(file));

    const scaleFilter =
      resolution === "original"
        ? []
        : ["-vf", `scale=${resolution}:force_original_aspect_ratio=decrease:flags=lanczos`];

    let codecArgs;
    if (outputFormat === "webm") {
      codecArgs = [
        "-c:v", "libvpx-vp9",
        "-crf", String(crf),
        "-b:v", "0",
        "-c:a", "libopus",
        "-b:a", "128k",
      ];
    } else {
      codecArgs = [
        "-c:v", "libx264",
        "-crf", String(crf),
        "-preset", "fast",
        "-c:a", "aac",
        "-b:a", "128k",
        "-movflags", "+faststart",
      ];
    }

    await ff.exec(["-i", inputName, ...scaleFilter, ...codecArgs, "-y", outputName]);

    const data = await ff.readFile(outputName);
    const mimeType = outputFormat === "webm" ? "video/webm" : "video/mp4";
    const blob = new Blob([data.buffer], { type: mimeType });

    return { url: URL.createObjectURL(blob), sizeBytes: blob.size, mimeType };
  } finally {
    if (progressHandler) ff.off("progress", progressHandler);
    try { await ff.deleteFile(inputName); } catch (_) {}
    try { await ff.deleteFile(outputName); } catch (_) {}
  }
}

function getExt(filename) {
  const m = filename?.match(/\.[^.]+$/);
  return m ? m[0].toLowerCase() : null;
}

export { fetchFile };
