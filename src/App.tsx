import { useState, useCallback } from "react";
import DropZone from "./components/DropZone";
import ImagePreview from "./components/ImagePreview";
import QualitySlider from "./components/QualitySlider";
import { compressImage, CompressedResult } from "./components/compress";
import VideoCompressor from "./tools/VideoCompressor";

type Tool = "image" | "video";

export default function App() {
  const [tool, setTool] = useState<Tool>("image");
  const [original, setOriginal] = useState<File | null>(null);
  const [compressed, setCompressed] = useState<CompressedResult | null>(null);
  const [quality, setQuality] = useState(80);
  const [loading, setLoading] = useState(false);

  const handleFile = useCallback(
    async (file: File) => {
      setOriginal(file);
      setCompressed(null);
      setLoading(true);
      const result = await compressImage(file, quality);
      setCompressed(result);
      setLoading(false);
    },
    [quality]
  );

  const handleQualityChange = useCallback(
    async (newQuality: number) => {
      setQuality(newQuality);
      if (!original) return;
      setLoading(true);
      const result = await compressImage(original, newQuality);
      setCompressed(result);
      setLoading(false);
    },
    [original]
  );

  const handleDownload = useCallback(() => {
    if (!compressed || !original) return;
    const ext = original.type === "image/png" ? "png" : "jpg";
    const a = document.createElement("a");
    a.href = compressed.dataUrl;
    a.download = `compressed.${ext}`;
    a.click();
  }, [compressed, original]);

  const handleReset = useCallback(() => {
    setOriginal(null);
    setCompressed(null);
  }, []);

  return (
    <div className="app">
      <header className="header">
        <h1 className="logo">ImagePress</h1>
        <p className="tagline">Compress images and videos instantly in your browser</p>
        <div className="tool-tabs">
          <button
            className={`tool-tab${tool === "image" ? " tool-tab--active" : ""}`}
            onClick={() => setTool("image")}
          >
            Images
          </button>
          <button
            className={`tool-tab${tool === "video" ? " tool-tab--active" : ""}`}
            onClick={() => setTool("video")}
          >
            Videos
          </button>
        </div>
      </header>

      <main className="main">
        {tool === "video" ? (
          <VideoCompressor />
        ) : !original ? (
          <DropZone onFile={handleFile} />
        ) : (
          <div className="workspace">
            <div className="controls-bar">
              <QualitySlider quality={quality} onChange={handleQualityChange} />
              <div className="actions">
                <button className="btn btn-secondary" onClick={handleReset}>
                  New Image
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleDownload}
                  disabled={!compressed || loading}
                >
                  {loading ? "Compressing…" : "Download"}
                </button>
              </div>
            </div>

            <ImagePreview
              original={original}
              compressed={compressed}
              loading={loading}
            />
          </div>
        )}
      </main>
    </div>
  );
}
