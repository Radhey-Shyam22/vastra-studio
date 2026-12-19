import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crop, Download, Move, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  applySubtleSharpen,
  computeCropRect,
  computeExportDimensions,
  CROP_PRESETS,
  getPresetAspectRatio,
  type CropPresetId,
} from '../utils/exportLogic';
import { buildTryOnDownloadFilename } from '../utils/tryonLogic';
import type { TranslationCopy } from '../data/translations';

interface ExportStudioModalProps {
  open: boolean;
  imageUrl: string;
  garmentLabel: string;
  copy: TranslationCopy;
  onClose: () => void;
}

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  open,
  imageUrl,
  garmentLabel,
  copy,
  onClose,
}) => {
  const [preset, setPreset] = useState<CropPresetId>('original');
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [hdUpscale, setHdUpscale] = useState<boolean>(true);
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 768, h: 1024 });

  const imageRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(
    null,
  );

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  // Reset crop whenever modal opens with a new image
  useEffect(() => {
    if (!open) return;
    setPreset('original');
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setExportError(null);
  }, [open, imageUrl]);

  // Load source image into HTMLImageElement
  useEffect(() => {
    if (!open || !imageUrl) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      imageRef.current = img;
      setNaturalSize({
        w: Math.max(1, img.naturalWidth || 768),
        h: Math.max(1, img.naturalHeight || 1024),
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      setExportError('Could not load image for cropping. Please try again.');
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [open, imageUrl]);

  const targetAspect = useMemo(() => getPresetAspectRatio(preset), [preset]);

  const cropRect = useMemo(
    () => computeCropRect(naturalSize.w, naturalSize.h, targetAspect, zoom, panX, panY),
    [naturalSize.w, naturalSize.h, targetAspect, zoom, panX, panY],
  );

  const exportDimensions = useMemo(
    () => computeExportDimensions(cropRect.sw, cropRect.sh, hdUpscale),
    [cropRect.sw, cropRect.sh, hdUpscale],
  );

  // Render live cropped preview canvas
  useEffect(() => {
    if (!open) return;
    const canvas = previewCanvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !img.complete || img.naturalWidth === 0) return;

    const maxPreviewEdge = 520;
    const cropAspect = cropRect.sw / Math.max(1, cropRect.sh);
    let cssW = maxPreviewEdge;
    let cssH = maxPreviewEdge / cropAspect;
    if (cssH > 460) {
      cssH = 460;
      cssW = cssH * cropAspect;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    canvas.style.aspectRatio = `${cropRect.sw} / ${Math.max(1, cropRect.sh)}`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      cropRect.sx,
      cropRect.sy,
      cropRect.sw,
      cropRect.sh,
      0,
      0,
      canvas.width,
      canvas.height,
    );

    // Subtle rule-of-thirds guides while dragging or zoomed
    if (isDragging || zoom > 1.01 || preset !== 'original') {
      ctx.save();
      ctx.strokeStyle = isDragging ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = Math.max(1, dpr);
      for (const fraction of [1 / 3, 2 / 3]) {
        const vx = Math.round(canvas.width * fraction) + 0.5;
        const hy = Math.round(canvas.height * fraction) + 0.5;
        ctx.beginPath();
        ctx.moveTo(vx, 0);
        ctx.lineTo(vx, canvas.height);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, hy);
        ctx.lineTo(canvas.width, hy);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [open, cropRect, naturalSize, isDragging, zoom, preset]);

  if (!open) return null;

  const canPan =
    cropRect.sw < naturalSize.w - 1 || cropRect.sh < naturalSize.h - 1;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canPan) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startPanX: panX,
      startPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = 1 / 120;
    const nextPanX = Math.max(-1, Math.min(1, dragStartRef.current.startPanX - dx * sensitivity));
    const nextPanY = Math.max(-1, Math.min(1, dragStartRef.current.startPanY - dy * sensitivity));
    setPanX(nextPanX);
    setPanY(nextPanY);
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    setIsDragging(false);
  };

  const handleReset = () => {
    setPreset('original');
    setZoom(1);
    setPanX(0);
    setPanY(0);
  };

  const handleDownloadFinal = async () => {
    const img = imageRef.current;
    if (!img || !img.complete || img.naturalWidth === 0 || isExporting) return;

    setIsExporting(true);
    setExportError(null);
    try {
      const { width, height } = exportDimensions;
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas export unavailable');
      }

      if (format === 'jpg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        img,
        cropRect.sx,
        cropRect.sy,
        cropRect.sw,
        cropRect.sh,
        0,
        0,
        width,
        height,
      );

      if (hdUpscale) {
        const imgData = ctx.getImageData(0, 0, width, height);
        applySubtleSharpen(imgData.data, width, height, 0.28);
        ctx.putImageData(imgData, 0, 0);
      }

      const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
      const dataUrl = offscreen.toDataURL(mimeType, format === 'jpg' ? 0.94 : undefined);
      const labelForFile = hdUpscale ? `${garmentLabel}-hd` : garmentLabel;
      const filename = buildTryOnDownloadFilename(labelForFile, Date.now(), format);

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setExportError('Export failed. Try lowering zoom or switching format.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      data-testid="export-studio-modal"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-white border border-[#E2E5E9] rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#ECEEF1] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Crop className="w-4 h-4 text-[#2B4C7E] shrink-0" aria-hidden="true" />
            <h3
              id="export-modal-title"
              className="text-sm sm:text-base font-semibold text-[#111315] truncate"
            >
              {copy.exportModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close HD crop studio"
            className="p-1.5 text-[#525866] hover:text-[#111315] hover:bg-[#F1F3F5] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col lg:grid lg:grid-cols-[1fr_300px] overflow-y-auto flex-1 min-h-0">
          {/* Preview Stage */}
          <div className="bg-[#F8F9FA] p-4 sm:p-6 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-[#ECEEF1] shrink-0">
            <div className="rounded-xl overflow-hidden border border-[#D4D8DF] bg-white shadow-xs shrink-0">
              <canvas
                ref={previewCanvasRef}
                data-testid="export-preview-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`block max-w-full max-h-[260px] sm:max-h-[440px] w-auto h-auto touch-none ${
                  canPan ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
                }`}
              />
            </div>
            {canPan && (
              <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#525866]">
                <Move className="w-3 h-3" aria-hidden="true" />
                Drag preview to reposition framing
              </p>
            )}
          </div>

          {/* Controls Sidebar */}
          <div className="p-5 flex flex-col gap-5 bg-white">
            {/* Aspect Ratio Presets */}
            <div>
              <span className="block text-xs font-semibold text-[#111315] mb-2">
                {copy.exportCropPresetLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CROP_PRESETS.map((item) => {
                  const active = preset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`crop-preset-${item.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        setPreset(item.id);
                        setPanX(0);
                        setPanY(0);
                      }}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#111315] text-white border-[#111315]'
                          : 'bg-[#F8F9FA] text-[#525866] border-[#E2E5E9] hover:text-[#111315] hover:border-[#C5CBD3]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Zoom Slider */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="export-zoom-slider"
                  className="text-xs font-semibold text-[#111315]"
                >
                  {copy.exportZoomLabel}
                </label>
                <span className="text-xs font-medium text-[#525866] tabular-nums">
                  {zoom.toFixed(2)}×
                </span>
              </div>
              <input
                id="export-zoom-slider"
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#111315] cursor-pointer"
              />
            </div>

            {/* HD 2x Upscale Toggle */}
            <label
              htmlFor="hd-upscale-checkbox"
              className="flex items-start gap-2.5 p-3 rounded-xl border border-[#CBD5E6] bg-[#F2F5FA] cursor-pointer"
            >
              <input
                id="hd-upscale-checkbox"
                type="checkbox"
                data-testid="hd-upscale-toggle"
                checked={hdUpscale}
                onChange={(e) => setHdUpscale(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#2B4C7E] cursor-pointer"
              />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111315]">
                  <Sparkles className="w-3.5 h-3.5 text-[#2B4C7E] shrink-0" aria-hidden="true" />
                  {copy.exportUpscaleLabel}
                </span>
                <span className="block text-[11px] text-[#525866] mt-0.5 leading-snug">
                  {copy.exportUpscaleHint}
                </span>
              </span>
            </label>

            {/* Format Selector */}
            <div>
              <span className="block text-xs font-semibold text-[#111315] mb-2">
                {copy.exportFormatLabel}
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1F3F5] rounded-lg">
                {(['png', 'jpg'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    aria-pressed={format === fmt}
                    onClick={() => setFormat(fmt)}
                    className={`py-1.5 text-xs font-semibold uppercase rounded-md transition-colors cursor-pointer ${
                      format === fmt
                        ? 'bg-white text-[#111315] shadow-xs'
                        : 'text-[#525866] hover:text-[#111315]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* Output Resolution Readout */}
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F8F9FA] border border-[#E2E5E9]">
              <span className="text-xs font-medium text-[#525866]">
                {copy.exportOutputSizeLabel}
              </span>
              <span
                data-testid="export-output-resolution"
                className="text-xs font-semibold text-[#111315] tabular-nums"
              >
                {exportDimensions.width} × {exportDimensions.height} px
              </span>
            </div>

            {exportError && (
              <p
                role="alert"
                className="text-xs font-medium text-[#7D2118] bg-[#FDF3F2] border border-[#F2C6C2] rounded-lg px-3 py-2"
              >
                {exportError}
              </p>
            )}

            {/* Actions */}
            <div className="mt-auto flex flex-col gap-2 pt-1">
              <button
                type="button"
                data-testid="export-download-btn"
                onClick={() => void handleDownloadFinal()}
                disabled={isExporting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {isExporting ? 'Exporting...' : copy.exportDownloadBtn}
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#525866] bg-white border border-[#E2E5E9] rounded-lg hover:text-[#111315] hover:border-[#C5CBD3] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.exportResetBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
