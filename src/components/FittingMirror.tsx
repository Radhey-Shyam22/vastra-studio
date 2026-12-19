import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Box,
  Columns2,
  Crop,
  Download,
  Maximize2,
  MoveHorizontal,
  RefreshCw,
  Shirt,
  X,
} from 'lucide-react';
import {
  buildTryOnDownloadFilename,
  computeComparePercent,
  type LanguageCode,
} from '../utils/tryonLogic';
import type { TranslationCopy } from '../data/translations';
import { downloadDataUrlAsFormat } from '../utils/imageClient';
import { Viewer3D } from './Viewer3D';
import { ExportStudioModal } from './ExportStudioModal';

export type MirrorViewMode = 'split' | 'side-by-side' | 'result' | '3d';

interface FittingMirrorProps {
  personImage: string | null;
  personLabel: string;
  garmentImage: string | null;
  garmentLabel: string;
  resultImage: string | null;
  engineUsed: string | null;
  isGenerating: boolean;
  elapsedSeconds: number;
  errorMessage: string | null;
  viewMode: MirrorViewMode;
  onViewModeChange: (mode: MirrorViewMode) => void;
  glbUrl: string | null;
  engine3d: string | null;
  isGenerating3d: boolean;
  elapsed3dSeconds: number;
  error3d: string | null;
  language: LanguageCode;
  copy: TranslationCopy;
  onRetry: () => void;
  onCancel: () => void;
  onRequest3D: () => void;
  onCancel3D: () => void;
}

export const FittingMirror: React.FC<FittingMirrorProps> = ({
  personImage,
  personLabel,
  garmentImage,
  garmentLabel,
  resultImage,
  engineUsed,
  isGenerating,
  elapsedSeconds,
  errorMessage,
  viewMode,
  onViewModeChange,
  glbUrl,
  engine3d,
  isGenerating3d,
  elapsed3dSeconds,
  error3d,
  language,
  copy,
  onRetry,
  onCancel,
  onRequest3D,
  onCancel3D,
}) => {
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [downloadFormat, setDownloadFormat] = useState<'png' | 'jpg'>('png');
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSplitPercent(computeComparePercent(clientX, rect.left, rect.width));
  };

  const handleDownload = async () => {
    if (!resultImage || isDownloading) return;
    setIsDownloading(true);
    try {
      const filename = buildTryOnDownloadFilename(garmentLabel, Date.now(), downloadFormat);
      await downloadDataUrlAsFormat(resultImage, filename, downloadFormat);
    } finally {
      setIsDownloading(false);
    }
  };

  const loadingStage =
    elapsedSeconds < 8
      ? copy.loadingStage1
      : elapsedSeconds < 20
        ? copy.loadingStage2
        : copy.loadingStage3;

  const activeEngineSubtitle =
    viewMode === '3d' && engine3d && glbUrl ? engine3d : engineUsed;

  const handleTabSelect = (tabId: MirrorViewMode) => {
    onViewModeChange(tabId);
    if (tabId === '3d' && !glbUrl && !isGenerating3d) {
      onRequest3D();
    }
  };

  return (
    <section
      aria-labelledby="mirror-heading"
      className="bg-white border border-[#E2E5E9] rounded-xl p-5 flex flex-col"
    >
      {/* Mirror Toolbar */}
      <div className="flex flex-col gap-3 pb-4 border-b border-[#ECEEF1]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h2 id="mirror-heading" className="text-lg font-semibold tracking-tight text-[#111315] whitespace-nowrap">
              {copy.mirrorTitle}
            </h2>
            {activeEngineSubtitle && resultImage && (
              <p className="text-xs text-[#525866] mt-0.5 truncate">
                {garmentLabel} <span aria-hidden="true">·</span> {activeEngineSubtitle}
              </p>
            )}
          </div>

          {resultImage && (
            <div
              role="tablist"
              aria-label="Comparison view mode"
              className="inline-flex flex-wrap items-center p-1 bg-[#F1F3F5] rounded-lg w-fit"
            >
              {(
                [
                  { id: 'split', label: copy.viewSplit },
                  { id: 'side-by-side', label: copy.viewSideBySide },
                  { id: 'result', label: copy.viewResult },
                  { id: '3d', label: copy.view3dTab },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.id}
                  onClick={() => handleTabSelect(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === tab.id
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#525866] hover:text-[#111315]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {resultImage && viewMode !== '3d' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              data-testid="view-3d-btn"
              onClick={() => {
                onViewModeChange('3d');
                if (!glbUrl && !isGenerating3d) {
                  onRequest3D();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#2B4C7E] bg-[#F2F5FA] border border-[#CBD5E6] rounded-lg hover:bg-[#E7EEF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              {copy.view3dBtn}
            </button>

            <div className="flex flex-wrap items-center gap-1.5">

              <label htmlFor="download-format-select" className="sr-only">
                Download format
              </label>
              <select
                id="download-format-select"
                value={downloadFormat}
                onChange={(e) => setDownloadFormat(e.target.value === 'jpg' ? 'jpg' : 'png')}
                className="px-2.5 py-2 text-xs font-medium bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg text-[#111315] focus:outline-none focus:border-[#2B4C7E] cursor-pointer"
              >
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
              </select>

              <button
                type="button"
                data-testid="open-export-btn"
                onClick={() => setIsExportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111315] bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg hover:bg-[#ECEEF1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.exportCropBtn}
              </button>

              <button
                type="button"
                onClick={() => setIsZoomOpen(true)}
                aria-label={language === 'hi' ? 'बड़ा करके देखें' : 'Zoom result image'}
                className="p-2 text-[#111315] bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg hover:bg-[#ECEEF1] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={isDownloading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.downloadBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Stage Content */}
      <div className="mt-4">
        {errorMessage && (
          <div
            role="alert"
            className="mb-4 flex items-start justify-between gap-4 p-4 rounded-lg bg-[#FDF3F2] border border-[#F2C6C2] text-[#7D2118]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">{errorMessage}</p>
              </div>
            </div>
            {personImage && garmentImage && !isGenerating && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#E4A7A1] rounded-lg text-[#7D2118] hover:bg-[#FAF0EF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.retryBtn}
              </button>
            )}
          </div>
        )}

        {isGenerating ? (
          <div
            data-testid="mirror-loading"
            className="min-h-[500px] rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] flex flex-col items-center justify-center p-8 text-center"
          >
            <div className="w-12 h-12 rounded-full border-2 border-[#D4D8DF] border-t-[#111315] animate-spin mb-5" />
            <p className="text-base font-semibold text-[#111315]">{loadingStage}</p>
            <p className="text-xs text-[#525866] mt-1.5 tabular-nums">
              {elapsedSeconds}s{' '}
              <span aria-hidden="true">·</span>{' '}
              {language === 'hi'
                ? 'आमतौर पर 15–35 सेकंड लगते हैं'
                : 'Usually completes in 15–35 seconds'}
            </p>
            <button
              type="button"
              onClick={onCancel}
              className="mt-6 px-4 py-2 text-xs font-medium text-[#525866] bg-white border border-[#D4D8DF] rounded-lg hover:text-[#111315] hover:border-[#111315] transition-colors cursor-pointer"
            >
              {copy.cancelBtn}
            </button>
          </div>
        ) : resultImage && personImage ? (
          <div>
            {viewMode === 'split' && (
              <div
                ref={stageRef}
                data-testid="split-compare-stage"
                onPointerDown={(e) => {
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                  handlePointerMove(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) handlePointerMove(e.clientX);
                }}
                className="relative w-full max-w-[540px] mx-auto aspect-[3/4] rounded-xl overflow-hidden bg-[#F1F3F5] border border-[#E2E5E9] select-none touch-none"
              >
                {/* After (Full base layer) */}
                <img
                  src={resultImage}
                  alt={`${personLabel} wearing ${garmentLabel}`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-top"
                />

                {/* Before (Clipped overlay layer) */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <img
                    src={personImage}
                    alt={personLabel}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>

                {/* Labels */}
                <span className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-semibold bg-white/90 text-[#111315] rounded-md pointer-events-none">
                  {copy.beforeLabel}
                </span>
                <span className="absolute top-3 right-3 px-2.5 py-1 text-[11px] font-semibold bg-[#111315]/90 text-white rounded-md pointer-events-none">
                  {copy.afterLabel}
                </span>

                {/* Vertical Divider Handle */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-sm pointer-events-none"
                  style={{ left: `${splitPercent}%` }}
                >
                  <div className="w-9 h-9 rounded-full bg-white border border-[#D4D8DF] shadow-md flex items-center justify-center text-[#111315] -translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2">
                    <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>

                {/* Accessible Range Control */}
                <input
                  type="range"
                  min={2}
                  max={98}
                  value={splitPercent}
                  aria-label={language === 'hi' ? 'पहले और बाद में तुलना स्लाइडर' : 'Before and after comparison slider'}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />
              </div>
            )}

            {viewMode === 'side-by-side' && (
              <div
                data-testid="side-by-side-stage"
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <figure className="rounded-xl overflow-hidden border border-[#E2E5E9] bg-[#F8F9FA]">
                  <div className="aspect-[3/4] w-full overflow-hidden">
                    <img
                      src={personImage}
                      alt={personLabel}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <figcaption className="px-3 py-2 text-xs font-medium text-[#525866] border-t border-[#ECEEF1] bg-white">
                    {copy.beforeLabel} <span aria-hidden="true">·</span> {personLabel}
                  </figcaption>
                </figure>

                <figure className="rounded-xl overflow-hidden border border-[#2B4C7E] bg-[#F8F9FA]">
                  <div className="aspect-[3/4] w-full overflow-hidden">
                    <img
                      src={resultImage}
                      alt={`${personLabel} wearing ${garmentLabel}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <figcaption className="px-3 py-2 text-xs font-semibold text-[#111315] border-t border-[#ECEEF1] bg-white">
                    {copy.afterLabel} <span aria-hidden="true">·</span> {garmentLabel}
                  </figcaption>
                </figure>
              </div>
            )}

            {viewMode === 'result' && (
              <div
                data-testid="result-only-stage"
                className="max-w-[540px] mx-auto rounded-xl overflow-hidden border border-[#E2E5E9] bg-[#F8F9FA]"
              >
                <div className="aspect-[3/4] w-full">
                  <img
                    src={resultImage}
                    alt={`${personLabel} wearing ${garmentLabel}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>
            )}

            {viewMode === '3d' && (
              <div>
                {isGenerating3d ? (
                  <div
                    data-testid="mirror-3d-loading"
                    className="min-h-[520px] rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] flex flex-col items-center justify-center p-8 text-center"
                  >
                    <div className="w-12 h-12 rounded-full border-2 border-[#D4D8DF] border-t-[#2B4C7E] animate-spin mb-5" />
                    <p className="text-base font-semibold text-[#111315]">{copy.loading3dTitle}</p>
                    <p className="text-xs text-[#525866] mt-1.5 tabular-nums">
                      {elapsed3dSeconds}s <span aria-hidden="true">·</span> {copy.loading3dHint}
                    </p>
                    <button
                      type="button"
                      onClick={onCancel3D}
                      className="mt-6 px-4 py-2 text-xs font-medium text-[#525866] bg-white border border-[#D4D8DF] rounded-lg hover:text-[#111315] hover:border-[#111315] transition-colors cursor-pointer"
                    >
                      {copy.cancelBtn}
                    </button>
                  </div>
                ) : error3d && !glbUrl ? (
                  <div
                    data-testid="mirror-3d-error"
                    className="min-h-[440px] rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] flex flex-col items-center justify-center p-8 text-center"
                  >
                    <div
                      role="alert"
                      className="max-w-md w-full p-4 rounded-lg bg-[#FDF3F2] border border-[#F2C6C2] text-[#7D2118] text-sm font-medium"
                    >
                      {error3d}
                    </div>
                    <button
                      type="button"
                      onClick={onRequest3D}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      {copy.retryBtn}
                    </button>
                  </div>
                ) : glbUrl ? (
                  <Viewer3D glbDataUrl={glbUrl} garmentLabel={garmentLabel} copy={copy} />
                ) : (
                  <div className="min-h-[440px] rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] flex flex-col items-center justify-center p-8 text-center">
                    <button
                      type="button"
                      onClick={onRequest3D}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] transition-colors cursor-pointer"
                    >
                      <Box className="w-4 h-4" aria-hidden="true" />
                      {copy.view3dBtn}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Preview / Empty Staging State */
          <div
            data-testid="mirror-empty-stage"
            className="min-h-[500px] rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] p-6 flex flex-col justify-between"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 items-center">
              <div className="rounded-lg bg-white border border-[#E2E5E9] overflow-hidden">
                <div className="aspect-[3/4] bg-[#F1F3F5] flex items-center justify-center overflow-hidden">
                  {personImage ? (
                    <img
                      src={personImage}
                      alt={personLabel}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="p-6 text-center text-[#6B7280]">
                      <Columns2 className="w-7 h-7 mx-auto mb-2" aria-hidden="true" />
                      <p className="text-xs font-medium">{copy.step1Title}</p>
                    </div>
                  )}
                </div>
                <div className="px-3 py-2 border-t border-[#ECEEF1] text-xs font-medium text-[#525866] truncate">
                  {personImage ? personLabel : copy.uploadPersonBtn}
                </div>
              </div>

              <div className="rounded-lg bg-white border border-[#E2E5E9] overflow-hidden">
                <div className="aspect-[3/4] bg-[#F1F3F5] flex items-center justify-center overflow-hidden">
                  {garmentImage ? (
                    <img
                      src={garmentImage}
                      alt={garmentLabel}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="p-6 text-center text-[#6B7280]">
                      <Shirt className="w-7 h-7 mx-auto mb-2" aria-hidden="true" />
                      <p className="text-xs font-medium">{copy.step2Title}</p>
                    </div>
                  )}
                </div>
                <div className="px-3 py-2 border-t border-[#ECEEF1] text-xs font-medium text-[#525866] truncate">
                  {garmentImage ? garmentLabel : copy.tabWardrobe}
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#E2E5E9] text-center">
              <p className="text-sm font-semibold text-[#111315]">{copy.emptyMirrorTitle}</p>
              <p className="text-xs text-[#525866] mt-1 max-w-md mx-auto">{copy.emptyMirrorBody}</p>
            </div>
          </div>
        )}
      </div>

      {/* Lightbox Zoom Modal */}
      {isZoomOpen && resultImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={garmentLabel}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setIsZoomOpen(false)}
        >
          <div
            className="relative max-w-2xl w-full bg-white rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E5E9]">
              <p className="text-sm font-semibold text-[#111315] truncate">{garmentLabel}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsZoomOpen(false);
                    setIsExportOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111315] bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg hover:bg-[#ECEEF1] cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.exportCropBtn}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.downloadBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setIsZoomOpen(false)}
                  aria-label="Close zoom preview"
                  className="p-1.5 text-[#525866] hover:text-[#111315] rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="max-h-[80vh] overflow-auto bg-[#F8F9FA] flex items-center justify-center p-4">
              <img
                src={resultImage}
                alt={`${personLabel} wearing ${garmentLabel}`}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      <ExportStudioModal
        open={isExportOpen && Boolean(resultImage)}
        imageUrl={resultImage || ''}
        garmentLabel={garmentLabel}
        copy={copy}
        onClose={() => setIsExportOpen(false)}
      />
    </section>
  );
};
