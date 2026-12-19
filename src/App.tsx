import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Shirt } from 'lucide-react';
import { CURATED_WARDROBE, SAMPLE_MODELS } from './data/wardrobe';
import { TRANSLATIONS } from './data/translations';
import {
  validateTryOnInput,
  type GarmentItem,
  type LanguageCode,
  type TryOnGarmentType,
} from './utils/tryonLogic';
import { PersonUploader } from './components/PersonUploader';
import { GarmentSelector } from './components/GarmentSelector';
import { FittingMirror, type MirrorViewMode } from './components/FittingMirror';
import { FitAdvisorPanel } from './components/FitAdvisorPanel';
import { SavedLooksStrip, type SavedLook } from './components/SavedLooksStrip';
import {
  runImageTo3dRequest,
  runTryOnRequest,
  TryOnClientError,
} from './utils/tryonClient';
import { runFitAdvisorRequest } from './utils/fitAdvisorClient';
import {
  validateFitAdvisorRequest,
  type FitAdvisorReport,
  type FitPreference,
} from './utils/fitAdvisorLogic';

const SAVED_LOOKS_STORAGE_KEY = 'vastra_studio_looks_v1';

function loadSavedLooks(): SavedLook[] {
  try {
    const raw = localStorage.getItem(SAVED_LOOKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedLooks(looks: SavedLook[]) {
  try {
    localStorage.setItem(SAVED_LOOKS_STORAGE_KEY, JSON.stringify(looks.slice(0, 6)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export default function App() {
  const [language, setLanguage] = useState<LanguageCode>('en');
  const copy = TRANSLATIONS[language];

  // Person selection state (defaults to first sample studio portrait so user can test in 1 click)
  const [personImage, setPersonImage] = useState<string | null>(SAMPLE_MODELS[0].imageUrl);
  const [personLabel, setPersonLabel] = useState<string>(SAMPLE_MODELS[0].label);

  // Garment selection state
  const [garmentMode, setGarmentMode] = useState<'wardrobe' | 'custom'>('wardrobe');
  const [selectedGarment, setSelectedGarment] = useState<GarmentItem | null>(CURATED_WARDROBE[0]);
  const [customGarmentImage, setCustomGarmentImage] = useState<string | null>(null);
  const [customGarmentName, setCustomGarmentName] = useState<string>('Custom Garment');
  const [customGarmentType, setCustomGarmentType] = useState<TryOnGarmentType>('upper_body');
  const [customGarmentNote, setCustomGarmentNote] = useState<string>('');

  // Fit settings disclosure
  const [showAdvancedFit, setShowAdvancedFit] = useState(false);
  const [steps, setSteps] = useState<number>(25);
  const [autoCrop, setAutoCrop] = useState<boolean>(false);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>(() => loadSavedLooks());

  // 3D Viewer state
  const [mirrorViewMode, setMirrorViewMode] = useState<MirrorViewMode>('split');
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [engine3d, setEngine3d] = useState<string | null>(null);
  const [isGenerating3d, setIsGenerating3d] = useState(false);
  const [elapsed3dSeconds, setElapsed3dSeconds] = useState(0);
  const [error3d, setError3d] = useState<string | null>(null);

  // AI Size & Fit Advisor state
  const [advisorHeightCm, setAdvisorHeightCm] = useState<string>('');
  const [advisorWeightKg, setAdvisorWeightKg] = useState<string>('');
  const [advisorFitPref, setAdvisorFitPref] = useState<FitPreference>('regular');
  const [isAnalyzingFit, setIsAnalyzingFit] = useState(false);
  const [fitError, setFitError] = useState<string | null>(null);
  const [fitReport, setFitReport] = useState<FitAdvisorReport | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const abort3dRef = useRef<AbortController | null>(null);
  const abortFitRef = useRef<AbortController | null>(null);
  const glbCacheRef = useRef<Map<string, { glbUrl: string; engine: string }>>(new Map());
  const fitCacheRef = useRef<Map<string, FitAdvisorReport>>(new Map());
  const studioRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  useEffect(() => {
    if (!isGenerating3d) {
      setElapsed3dSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsed3dSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating3d]);

  useEffect(() => {
    const cache = glbCacheRef.current;
    return () => {
      abortControllerRef.current?.abort();
      abort3dRef.current?.abort();
      abortFitRef.current?.abort();
      for (const entry of cache.values()) {
        if (entry.glbUrl.startsWith('blob:')) {
          URL.revokeObjectURL(entry.glbUrl);
        }
      }
      cache.clear();
    };
  }, []);

  const activeGarmentImage =
    garmentMode === 'wardrobe' ? selectedGarment?.imageUrl ?? null : customGarmentImage;

  const activeGarmentLabel =
    garmentMode === 'wardrobe'
      ? selectedGarment
        ? language === 'hi'
          ? selectedGarment.nameHi
          : selectedGarment.name
        : 'Outfit'
      : customGarmentNote.trim() || customGarmentName;

  const activeGarmentDescription =
    garmentMode === 'wardrobe'
      ? selectedGarment?.description ?? ''
      : customGarmentNote.trim();

  const activeGarmentType: TryOnGarmentType =
    garmentMode === 'wardrobe' ? selectedGarment?.garmentType ?? 'upper_body' : customGarmentType;

  const fitCacheKey =
    personImage && activeGarmentImage
      ? `${personImage.slice(0, 96)}|${personImage.length}|${activeGarmentImage.slice(0, 96)}|${activeGarmentImage.length}|${advisorFitPref}|${advisorHeightCm.trim()}|${advisorWeightKg.trim()}|${language}`
      : '';

  useEffect(() => {
    setFitError(null);
    if (!fitCacheKey) {
      setFitReport(null);
      return;
    }
    setFitReport(fitCacheRef.current.get(fitCacheKey) ?? null);
  }, [fitCacheKey]);

  const handleAnalyzeFit = async () => {
    const validation = validateFitAdvisorRequest({
      personImage,
      garmentImage: activeGarmentImage,
      heightCm: advisorHeightCm,
      weightKg: advisorWeightKg,
      fitPreference: advisorFitPref,
    });
    if (!validation.valid) {
      setFitError(
        language === 'hi'
          ? validation.errorHi || validation.errorEn || 'Invalid measurements'
          : validation.errorEn || 'Invalid measurements',
      );
      return;
    }

    abortFitRef.current?.abort();
    const controller = new AbortController();
    abortFitRef.current = controller;

    setFitError(null);
    setIsAnalyzingFit(true);

    try {
      const result = await runFitAdvisorRequest(
        {
          personImage: personImage!,
          garmentImage: activeGarmentImage!,
          garmentLabel: activeGarmentLabel,
          garmentDescription: activeGarmentDescription,
          garmentType: activeGarmentType,
          fitPreference: advisorFitPref,
          heightCm: advisorHeightCm.trim() ? Number(advisorHeightCm) : null,
          weightKg: advisorWeightKg.trim() ? Number(advisorWeightKg) : null,
          language,
        },
        controller.signal,
      );
      if (fitCacheKey) {
        fitCacheRef.current.set(fitCacheKey, result.report);
      }
      setFitReport(result.report);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setFitError(
        err instanceof Error && err.message
          ? err.message
          : language === 'hi'
            ? 'साइज़ विश्लेषण पूरा नहीं हो सका।'
            : 'Could not complete fit analysis right now.',
      );
    } finally {
      setIsAnalyzingFit(false);
    }
  };

  const handleCancelFitAnalysis = () => {
    abortFitRef.current?.abort();
    setIsAnalyzingFit(false);
  };

  const handleGenerateTryOn = async () => {
    const validation = validateTryOnInput({
      personImage,
      garmentImage: activeGarmentImage,
    });
    if (!validation.valid) {
      setErrorMessage(
        language === 'hi'
          ? validation.errorHi || validation.errorEn || 'Invalid input'
          : validation.errorEn || 'Invalid input',
      );
      return;
    }

    abortControllerRef.current?.abort();
    abort3dRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMessage(null);
    setError3d(null);
    setIsGenerating3d(false);
    setIsGenerating(true);

    if (window.innerWidth < 1024) {
      mirrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    try {
      const payload = await runTryOnRequest(
        {
          personImage: personImage!,
          garmentImage: activeGarmentImage!,
          garmentDescription: activeGarmentDescription,
          garmentType: activeGarmentType,
          steps,
          autoCrop,
          seed: 42,
        },
        controller.signal,
      );

      setResultImage(payload.imageUrl);
      setEngineUsed(payload.engine || 'Virtual Try-On');
      setMirrorViewMode('split');
      const cached = glbCacheRef.current.get(payload.imageUrl);
      setGlbUrl(cached?.glbUrl ?? null);
      setEngine3d(cached?.engine ?? null);

      if (personImage && activeGarmentImage) {
        const newLook: SavedLook = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: Date.now(),
          personImage,
          personLabel,
          garmentImage: activeGarmentImage,
          garmentLabel: activeGarmentLabel,
          resultImage: payload.imageUrl,
          engineUsed: payload.engine || 'Virtual Try-On',
        };
        setSavedLooks((prev) => {
          const updated = [newLook, ...prev].slice(0, 6);
          persistSavedLooks(updated);
          return updated;
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof TryOnClientError && err.code === 'HF_QUOTA_BUSY') {
        setErrorMessage(
          language === 'hi'
            ? 'फ्री Hugging Face GPU सर्वर अभी व्यस्त है। कृपया थोड़ी देर में फिर प्रयास करें।'
            : 'Free Hugging Face ZeroGPU servers are temporarily busy. Please try again in a minute.',
        );
      } else if (err instanceof Error && err.message) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          language === 'hi'
            ? 'सर्वर से कनेक्शन टूट गया। कृपया फिर से कोशिश करें।'
            : 'Network error while generating your outfit. Please try again.',
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
  };

  const handleRequest3D = async () => {
    if (!resultImage) return;

    const cached = glbCacheRef.current.get(resultImage);
    if (cached) {
      setGlbUrl(cached.glbUrl);
      setEngine3d(cached.engine);
      setError3d(null);
      setMirrorViewMode('3d');
      return;
    }

    abort3dRef.current?.abort();
    const controller = new AbortController();
    abort3dRef.current = controller;

    setMirrorViewMode('3d');
    setError3d(null);
    setIsGenerating3d(true);

    try {
      const payload = await runImageTo3dRequest(
        { image: resultImage, seed: 42 },
        controller.signal,
      );
      glbCacheRef.current.set(resultImage, {
        glbUrl: payload.glbDataUrl,
        engine: payload.engine,
      });
      setGlbUrl(payload.glbDataUrl);
      setEngine3d(payload.engine);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof TryOnClientError && err.code === 'HF_QUOTA_BUSY') {
        setError3d(
          language === 'hi'
            ? 'फ्री 3D GPU सर्वर अभी व्यस्त है। कृपया थोड़ी देर में फिर प्रयास करें।'
            : 'Free 3D GPU servers are currently busy. Please try again in a minute.',
        );
      } else if (err instanceof Error && err.message) {
        setError3d(err.message);
      } else {
        setError3d(
          language === 'hi'
            ? '3D मॉडल बनाने में समस्या आई। कृपया फिर से कोशिश करें।'
            : 'Could not generate 3D model right now. Please try again.',
        );
      }
    } finally {
      setIsGenerating3d(false);
    }
  };

  const handleCancel3D = () => {
    abort3dRef.current?.abort();
    setIsGenerating3d(false);
    setMirrorViewMode('split');
  };

  const handleOpenSavedLook = (look: SavedLook) => {
    abort3dRef.current?.abort();
    setIsGenerating3d(false);
    setError3d(null);
    setPersonImage(look.personImage);
    setPersonLabel(look.personLabel);
    setResultImage(look.resultImage);
    setEngineUsed(look.engineUsed);
    setErrorMessage(null);
    setMirrorViewMode('split');
    const cached = glbCacheRef.current.get(look.resultImage);
    setGlbUrl(cached?.glbUrl ?? null);
    setEngine3d(cached?.engine ?? null);
    studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteSavedLook = (id: string) => {
    setSavedLooks((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      persistSavedLooks(updated);
      return updated;
    });
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#111315] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="bg-white border-b border-[#E2E5E9]">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#studio-section"
            className="font-display text-xl font-semibold tracking-tight text-[#111315] whitespace-nowrap shrink-0"
          >
            Vastra Studio
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525866]"
          >
            <a
              href="#studio-section"
              className="hover:text-[#111315] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navStudio}
            </a>
            <a
              href="#wardrobe-section"
              className="hover:text-[#111315] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navWardrobe}
            </a>
            <a
              href="#guide-section"
              className="hover:text-[#111315] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navGuide}
            </a>
            <a
              href="#looks-section"
              className="hover:text-[#111315] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navLooks}
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => studioRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navCta}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-5 sm:px-8 py-8 sm:py-10">
        {/* Studio Header & Language Toolbar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <h1
              className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111315] leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              {copy.heroTitle}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#525866] leading-relaxed">
              {copy.heroSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-[#E2E5E9] rounded-lg self-start shrink-0">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'en'
                  ? 'bg-[#111315] text-white'
                  : 'text-[#525866] hover:text-[#111315]'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              aria-pressed={language === 'hi'}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'hi'
                  ? 'bg-[#111315] text-white'
                  : 'text-[#525866] hover:text-[#111315]'
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        {/* Main 2-Column Fitting Studio */}
        <div
          id="studio-section"
          ref={studioRef}
          className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
        >
          {/* Left Column: Upload & Garment Controls */}
          <div className="lg:col-span-5 space-y-5">
            <PersonUploader
              personImage={personImage}
              personLabel={personLabel}
              sampleModels={SAMPLE_MODELS}
              language={language}
              copy={copy}
              onSelectPerson={(url, label) => {
                setPersonImage(url);
                setPersonLabel(label);
                setErrorMessage(null);
              }}
              onClearPerson={() => {
                setPersonImage(null);
                setPersonLabel('');
              }}
              onUploadError={(msg) => setErrorMessage(msg)}
            />

            <GarmentSelector
              wardrobe={CURATED_WARDROBE}
              mode={garmentMode}
              selectedGarmentId={selectedGarment?.id ?? null}
              customGarmentImage={customGarmentImage}
              customGarmentName={customGarmentName}
              garmentType={customGarmentType}
              garmentNote={customGarmentNote}
              language={language}
              copy={copy}
              onModeChange={(nextMode) => setGarmentMode(nextMode)}
              onSelectWardrobeItem={(item) => {
                setSelectedGarment(item);
                setErrorMessage(null);
              }}
              onCustomGarmentUpload={(url, name) => {
                setCustomGarmentImage(url);
                setCustomGarmentName(name);
                setErrorMessage(null);
              }}
              onClearCustomGarment={() => {
                setCustomGarmentImage(null);
                setCustomGarmentName('Custom Garment');
              }}
              onGarmentTypeChange={(t) => setCustomGarmentType(t)}
              onGarmentNoteChange={(n) => setCustomGarmentNote(n)}
              onUploadError={(msg) => setErrorMessage(msg)}
            />

            {/* Collapsible Fit Settings & Primary CTA */}
            <div className="bg-white border border-[#E2E5E9] rounded-xl p-5">
              <button
                type="button"
                aria-expanded={showAdvancedFit}
                onClick={() => setShowAdvancedFit((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs font-semibold text-[#525866] hover:text-[#111315] transition-colors cursor-pointer"
              >
                <span>{copy.fitOptionsToggle}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showAdvancedFit ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showAdvancedFit && (
                <div className="mt-4 pt-4 border-t border-[#ECEEF1] space-y-4">
                  <div>
                    <span className="block text-xs font-semibold text-[#111315] mb-2">
                      {copy.qualityLabel}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSteps(25)}
                        aria-pressed={steps === 25}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          steps === 25
                            ? 'bg-[#111315] text-white border-[#111315]'
                            : 'bg-[#F8F9FA] text-[#525866] border-[#E2E5E9]'
                        }`}
                      >
                        {copy.qualityBalanced}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSteps(35)}
                        aria-pressed={steps === 35}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          steps === 35
                            ? 'bg-[#111315] text-white border-[#111315]'
                            : 'bg-[#F8F9FA] text-[#525866] border-[#E2E5E9]'
                        }`}
                      >
                        {copy.qualityHigh}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-medium text-[#111315] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCrop}
                      onChange={(e) => setAutoCrop(e.target.checked)}
                      className="w-4 h-4 rounded border-[#CFD5DD] accent-[#111315]"
                    />
                    {copy.autoCropLabel}
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGenerateTryOn()}
                disabled={isGenerating}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Shirt className="w-4 h-4" aria-hidden="true" />
                {isGenerating ? copy.generatingBtn : copy.tryOnBtn}
              </button>
            </div>
          </div>

          {/* Right Column: Live Fitting Mirror + AI Size & Fit Advisor */}
          <div ref={mirrorRef} className="lg:col-span-7 space-y-5">
            <FittingMirror
              personImage={personImage}
              personLabel={personLabel}
              garmentImage={activeGarmentImage}
              garmentLabel={activeGarmentLabel}
              resultImage={resultImage}
              engineUsed={engineUsed}
              isGenerating={isGenerating}
              elapsedSeconds={elapsedSeconds}
              errorMessage={errorMessage}
              viewMode={mirrorViewMode}
              onViewModeChange={setMirrorViewMode}
              glbUrl={glbUrl}
              engine3d={engine3d}
              isGenerating3d={isGenerating3d}
              elapsed3dSeconds={elapsed3dSeconds}
              error3d={error3d}
              language={language}
              copy={copy}
              onRetry={() => void handleGenerateTryOn()}
              onCancel={handleCancel}
              onRequest3D={() => void handleRequest3D()}
              onCancel3D={handleCancel3D}
            />

            <FitAdvisorPanel
              personImage={personImage}
              personLabel={personLabel}
              garmentImage={activeGarmentImage}
              garmentLabel={activeGarmentLabel}
              heightCm={advisorHeightCm}
              weightKg={advisorWeightKg}
              fitPreference={advisorFitPref}
              isAnalyzing={isAnalyzingFit}
              errorMessage={fitError}
              report={fitReport}
              language={language}
              copy={copy}
              onHeightChange={setAdvisorHeightCm}
              onWeightChange={setAdvisorWeightKg}
              onFitPreferenceChange={setAdvisorFitPref}
              onAnalyze={() => void handleAnalyzeFit()}
              onCancel={handleCancelFitAnalysis}
            />
          </div>
        </div>

        {/* Saved Looks Strip */}
        <SavedLooksStrip
          looks={savedLooks}
          copy={copy}
          onOpenLook={handleOpenSavedLook}
          onDeleteLook={handleDeleteSavedLook}
        />

        {/* How It Works Editorial Section */}
        <section id="guide-section" aria-labelledby="guide-heading" className="pt-14 pb-6">
          <h2 id="guide-heading" className="text-2xl font-semibold tracking-tight text-[#111315] mb-6">
            {copy.guideTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#E2E5E9] rounded-xl p-5">
              <h3 className="text-base font-semibold text-[#111315] mb-2">{copy.guide1Title}</h3>
              <p className="text-sm text-[#525866] leading-relaxed">{copy.guide1Body}</p>
            </div>
            <div className="bg-white border border-[#E2E5E9] rounded-xl p-5">
              <h3 className="text-base font-semibold text-[#111315] mb-2">{copy.guide2Title}</h3>
              <p className="text-sm text-[#525866] leading-relaxed">{copy.guide2Body}</p>
            </div>
            <div className="bg-white border border-[#E2E5E9] rounded-xl p-5">
              <h3 className="text-base font-semibold text-[#111315] mb-2">{copy.guide3Title}</h3>
              <p className="text-sm text-[#525866] leading-relaxed">{copy.guide3Body}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E5E9] bg-white mt-10">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#525866]">
          <span className="font-display text-sm font-semibold text-[#111315]">Vastra Studio</span>
          <p className="text-center sm:text-right">{copy.footerNote}</p>
        </div>
      </footer>
    </div>
  );
}
