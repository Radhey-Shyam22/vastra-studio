import React from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Check,
  Maximize,
  Minimize2,
  RefreshCw,
  Ruler,
  Scissors,
} from 'lucide-react';
import type { TranslationCopy } from '../data/translations';
import type {
  FitAdvisorReport,
  FitPreference,
  FitZoneRating,
} from '../utils/fitAdvisorLogic';
import type { LanguageCode } from '../utils/tryonLogic';

interface FitAdvisorPanelProps {
  personImage: string | null;
  personLabel: string;
  garmentImage: string | null;
  garmentLabel: string;
  heightCm: string;
  weightKg: string;
  fitPreference: FitPreference;
  isAnalyzing: boolean;
  errorMessage: string | null;
  report: FitAdvisorReport | null;
  language: LanguageCode;
  copy: TranslationCopy;
  onHeightChange: (val: string) => void;
  onWeightChange: (val: string) => void;
  onFitPreferenceChange: (pref: FitPreference) => void;
  onAnalyze: () => void;
  onCancel: () => void;
}

function ZoneRatingIcon({ rating }: { rating: FitZoneRating }) {
  switch (rating) {
    case 'ideal':
      return <Check className="w-3.5 h-3.5 text-[#1B5E3A] shrink-0" aria-hidden="true" />;
    case 'snug':
      return <Minimize2 className="w-3.5 h-3.5 text-[#8A5311] shrink-0" aria-hidden="true" />;
    case 'relaxed':
      return <Maximize className="w-3.5 h-3.5 text-[#2B4C7E] shrink-0" aria-hidden="true" />;
    case 'long':
    case 'short':
      return <ArrowDownUp className="w-3.5 h-3.5 text-[#525866] shrink-0" aria-hidden="true" />;
  }
}

export const FitAdvisorPanel: React.FC<FitAdvisorPanelProps> = ({
  personImage,
  personLabel,
  garmentImage,
  garmentLabel,
  heightCm,
  weightKg,
  fitPreference,
  isAnalyzing,
  errorMessage,
  report,
  language,
  copy,
  onHeightChange,
  onWeightChange,
  onFitPreferenceChange,
  onAnalyze,
  onCancel,
}) => {
  const canAnalyze = Boolean(personImage && garmentImage) && !isAnalyzing;

  return (
    <section
      id="fit-advisor-panel"
      data-testid="fit-advisor-panel"
      aria-labelledby="fit-advisor-heading"
      className="bg-white border border-[#E2E5E9] rounded-xl p-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#ECEEF1]">
        <div>
          <h2
            id="fit-advisor-heading"
            className="text-lg font-semibold tracking-tight text-[#111315]"
          >
            {copy.fitAdvisorTitle}
          </h2>
          <p className="text-xs text-[#525866] mt-0.5">
            {personLabel || (language === 'hi' ? 'फ़ोटो चयनित नहीं' : 'No portrait selected')}
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            {garmentLabel}
          </p>
        </div>

        <button
          type="button"
          data-testid="analyze-fit-btn"
          onClick={onAnalyze}
          disabled={!canAnalyze}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
          {isAnalyzing
            ? copy.fitAnalyzingBtn
            : report
              ? copy.fitReanalyzeBtn
              : copy.fitAnalyzeBtn}
        </button>
      </div>

      {/* Optional Measurements & Fit Preference Controls */}
      <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end border-b border-[#ECEEF1]">
        <div className="sm:col-span-3">
          <label
            htmlFor="advisor-height-input"
            className="block text-xs font-medium text-[#525866] mb-1.5"
          >
            {copy.fitHeightLabel}
          </label>
          <input
            id="advisor-height-input"
            type="number"
            inputMode="numeric"
            min={110}
            max={240}
            value={heightCm}
            onChange={(e) => onHeightChange(e.target.value)}
            placeholder="170"
            className="w-full px-3 py-2 text-sm tabular-nums bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg text-[#111315] placeholder:text-[#8C939E] focus:outline-none focus:border-[#2B4C7E]"
          />
        </div>

        <div className="sm:col-span-3">
          <label
            htmlFor="advisor-weight-input"
            className="block text-xs font-medium text-[#525866] mb-1.5"
          >
            {copy.fitWeightLabel}
          </label>
          <input
            id="advisor-weight-input"
            type="number"
            inputMode="numeric"
            min={25}
            max={250}
            value={weightKg}
            onChange={(e) => onWeightChange(e.target.value)}
            placeholder="64"
            className="w-full px-3 py-2 text-sm tabular-nums bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg text-[#111315] placeholder:text-[#8C939E] focus:outline-none focus:border-[#2B4C7E]"
          />
        </div>

        <div className="sm:col-span-6">
          <span className="block text-xs font-medium text-[#525866] mb-1.5">
            {copy.fitPreferenceLabel}
          </span>
          <div
            role="radiogroup"
            aria-label={copy.fitPreferenceLabel}
            className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F5] rounded-lg"
          >
            {(
              [
                { id: 'slim', label: copy.fitPrefSlim },
                { id: 'regular', label: copy.fitPrefRegular },
                { id: 'relaxed', label: copy.fitPrefRelaxed },
              ] as const
            ).map((pref) => {
              const active = fitPreference === pref.id;
              return (
                <button
                  key={pref.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onFitPreferenceChange(pref.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#525866] hover:text-[#111315]'
                  }`}
                >
                  {pref.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Error State */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start justify-between gap-4 p-4 rounded-lg bg-[#FDF3F2] border border-[#F2C6C2] text-[#7D2118]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <p className="text-sm font-medium">{errorMessage}</p>
          </div>
          {canAnalyze && (
            <button
              type="button"
              onClick={onAnalyze}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#E4A7A1] rounded-lg text-[#7D2118] hover:bg-[#FAF0EF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              {copy.retryBtn}
            </button>
          )}
        </div>
      )}

      {/* Loading State */}
      {isAnalyzing ? (
        <div
          data-testid="fit-advisor-loading"
          className="py-8 flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-8 h-8 rounded-full border-2 border-[#D4D8DF] border-t-[#111315] animate-spin shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#111315]">{copy.fitLoadingTitle}</p>
              <p className="text-xs text-[#525866] mt-0.5">{copy.fitLoadingSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-medium text-[#525866] bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg hover:text-[#111315] hover:border-[#111315] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copy.cancelBtn}
          </button>
        </div>
      ) : report ? (
        <div data-testid="fit-advisor-result" className="pt-5 space-y-5">
          {/* Primary Recommendation Verdict */}
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-5 border-b border-[#ECEEF1]">
            <div className="space-y-1.5 max-w-xl">
              <div className="flex flex-wrap items-baseline gap-2 text-xs text-[#525866]">
                <span className="font-semibold text-[#2B4C7E]">{copy.fitRecommendedLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{report.confidenceLabel}</span>
              </div>
              <p className="text-sm text-[#111315] leading-relaxed">{report.summaryVerdict}</p>
              <p className="text-xs text-[#525866]">
                {copy.fitAlternativePrefix}: {report.alternativeSize}
              </p>
            </div>

            <div className="shrink-0 sm:text-right">
              <span
                data-testid="recommended-size-value"
                className="font-display text-4xl font-semibold tracking-tight text-[#111315] tabular-nums"
              >
                {report.recommendedSize}
              </span>
            </div>
          </div>

          {/* Body Proportions Readout */}
          <div className="pb-5 border-b border-[#ECEEF1]">
            <h3 className="text-xs font-semibold text-[#525866] mb-3">
              {copy.fitProportionsHeading}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitBuildLabel}</span>
                <span className="text-sm font-semibold text-[#111315]">
                  {report.bodyProportions.buildType}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitShoulderHipLabel}</span>
                <span className="text-sm font-semibold text-[#111315]">
                  {report.bodyProportions.shoulderHipBalance}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitTorsoLegLabel}</span>
                <span className="text-sm font-semibold text-[#111315]">
                  {report.bodyProportions.torsoLegRatio}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#525866] leading-relaxed">
              {report.bodyProportions.proportionNotes}{' '}
              <span className="text-[#111315] font-medium">
                {report.garmentAnalysis.cutProfile}
              </span>{' '}
              ({report.garmentAnalysis.stretchAllowance})
            </p>
          </div>

          {/* Zone-by-Zone Garment Fit Breakdown */}
          {report.zoneBreakdown.length > 0 && (
            <div className="pb-5 border-b border-[#ECEEF1]">
              <h3 className="text-xs font-semibold text-[#525866] mb-3">
                {copy.fitZonesHeading}
              </h3>
              <div className="divide-y divide-[#ECEEF1]">
                {report.zoneBreakdown.map((item, idx) => (
                  <div
                    key={`${item.zone}-${idx}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-4"
                  >
                    <div className="flex items-center gap-2 sm:w-44 shrink-0">
                      <ZoneRatingIcon rating={item.rating} />
                      <span className="text-sm font-medium text-[#111315]">{item.zone}</span>
                    </div>
                    <p className="text-xs text-[#525866] flex-1">{item.note}</p>
                    <span className="text-xs font-semibold text-[#111315] whitespace-nowrap shrink-0">
                      {item.ratingLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Estimated Body / Garment Measurements */}
          <div className="pb-5 border-b border-[#ECEEF1]">
            <h3 className="text-xs font-semibold text-[#525866] mb-3">
              {copy.fitMeasurementsHeading}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitMeasShoulder}</span>
                <span className="text-sm font-semibold text-[#111315] tabular-nums">
                  {report.estimatedMeasurements.shoulderCm}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitMeasChest}</span>
                <span className="text-sm font-semibold text-[#111315] tabular-nums">
                  {report.estimatedMeasurements.chestCm}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitMeasWaist}</span>
                <span className="text-sm font-semibold text-[#111315] tabular-nums">
                  {report.estimatedMeasurements.waistCm}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#525866]">{copy.fitMeasLength}</span>
                <span className="text-sm font-semibold text-[#111315] tabular-nums">
                  {report.estimatedMeasurements.lengthCm}
                </span>
              </div>
            </div>
          </div>

          {/* Tailoring & Styling Guidance */}
          {report.tailoringTips.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Scissors className="w-3.5 h-3.5 text-[#525866]" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[#525866]">{copy.fitTipsHeading}</h3>
              </div>
              <ul className="space-y-1.5 text-xs text-[#525866]">
                {report.tailoringTips.map((tip, i) => (
                  <li key={i} className="leading-relaxed">
                    — {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="pt-4 flex items-center justify-between gap-4">
          <p className="text-xs text-[#525866] leading-relaxed">{copy.fitEmptyHint}</p>
        </div>
      )}
    </section>
  );
};
