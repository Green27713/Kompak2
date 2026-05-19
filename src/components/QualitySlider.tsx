interface QualitySliderProps {
  quality: number;
  onChange: (value: number) => void;
}

export default function QualitySlider({ quality, onChange }: QualitySliderProps) {
  return (
    <div className="quality-control">
      <label className="quality-label" htmlFor="quality-range">
        Quality
        <span className="quality-value">{quality}</span>
      </label>
      <input
        id="quality-range"
        type="range"
        min={1}
        max={100}
        value={quality}
        onChange={(e) => onChange(Number(e.target.value))}
        className="quality-range"
      />
      <div className="quality-ticks">
        <span>Low</span>
        <span>High</span>
      </div>
    </div>
  );
}
