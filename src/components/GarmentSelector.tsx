import React, { useRef, useState } from 'react';
import { Camera, Search, Shirt, Upload, X } from 'lucide-react';
import {
  filterGarments,
  type GarmentCategory,
  type GarmentItem,
  type LanguageCode,
  type TryOnGarmentType,
} from '../utils/tryonLogic';
import type { TranslationCopy } from '../data/translations';
import { fileToResizedDataUrl } from '../utils/imageClient';
import { CameraCaptureModal } from './CameraCaptureModal';

interface GarmentSelectorProps {
  wardrobe: GarmentItem[];
  mode: 'wardrobe' | 'custom';
  selectedGarmentId: string | null;
  customGarmentImage: string | null;
  customGarmentName: string;
  garmentType: TryOnGarmentType;
  garmentNote: string;
  language: LanguageCode;
  copy: TranslationCopy;
  onModeChange: (mode: 'wardrobe' | 'custom') => void;
  onSelectWardrobeItem: (item: GarmentItem) => void;
  onCustomGarmentUpload: (imageUrl: string, name: string) => void;
  onClearCustomGarment: () => void;
  onGarmentTypeChange: (type: TryOnGarmentType) => void;
  onGarmentNoteChange: (note: string) => void;
  onUploadError: (message: string) => void;
}

export const GarmentSelector: React.FC<GarmentSelectorProps> = ({
  wardrobe,
  mode,
  selectedGarmentId,
  customGarmentImage,
  customGarmentName,
  garmentType,
  garmentNote,
  language,
  copy,
  onModeChange,
  onSelectWardrobeItem,
  onCustomGarmentUpload,
  onClearCustomGarment,
  onGarmentTypeChange,
  onGarmentNoteChange,
  onUploadError,
}) => {
  const [category, setCategory] = useState<GarmentCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const customInputRef = useRef<HTMLInputElement>(null);

  const filtered = filterGarments(wardrobe, category, searchQuery);

  const categories: Array<{ id: GarmentCategory; label: string }> = [
    { id: 'all', label: copy.catAll },
    { id: 'ethnic', label: copy.catEthnic },
    { id: 'jackets', label: copy.catJackets },
    { id: 'shirts', label: copy.catShirts },
    { id: 'hoodies', label: copy.catHoodies },
    { id: 'tops', label: copy.catTops },
    { id: 'dresses', label: copy.catDresses },
    { id: 'bottoms', label: copy.catBottoms },
  ];

  const handleCustomFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onUploadError(
        language === 'hi'
          ? 'कृपया कपड़े की JPG, PNG या WebP फ़ोटो चुनें।'
          : 'Please choose a JPG, PNG, or WebP garment image.',
      );
      return;
    }
    try {
      const resized = await fileToResizedDataUrl(file, 1024);
      onCustomGarmentUpload(resized, file.name.replace(/\.[^.]+$/, '') || 'Custom Garment');
    } catch {
      onUploadError(
        language === 'hi' ? 'कपड़े की फ़ोटो लोड नहीं हो सकी।' : 'Could not load garment image.',
      );
    }
  };

  return (
    <section
      id="wardrobe-section"
      aria-labelledby="step-garment-heading"
      className="bg-white border border-[#E2E5E9] rounded-xl p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2
          id="step-garment-heading"
          className="text-lg font-semibold tracking-tight text-[#111315]"
        >
          {copy.step2Title}
        </h2>

        <div
          role="tablist"
          aria-label={copy.step2Title}
          className="inline-flex items-center p-1 bg-[#F1F3F5] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'wardrobe'}
            onClick={() => onModeChange('wardrobe')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'wardrobe'
                ? 'bg-white text-[#111315] shadow-xs'
                : 'text-[#525866] hover:text-[#111315]'
            }`}
          >
            {copy.tabWardrobe}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'custom'}
            onClick={() => onModeChange('custom')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'custom'
                ? 'bg-white text-[#111315] shadow-xs'
                : 'text-[#525866] hover:text-[#111315]'
            }`}
          >
            {copy.tabCustomGarment}
          </button>
        </div>
      </div>

      {mode === 'wardrobe' ? (
        <div>
          <div className="relative mb-3">
            <Search
              className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg text-[#111315] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2B4C7E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            {categories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#111315] text-white'
                      : 'bg-[#F1F3F5] text-[#525866] hover:text-[#111315]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[#E2E5E9] rounded-lg bg-[#F8F9FA]">
              <Shirt className="w-6 h-6 text-[#6B7280] mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm text-[#525866]">
                {language === 'hi'
                  ? 'इस खोज से कोई कपड़ा नहीं मिला।'
                  : 'No garments match that filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filtered.map((item) => {
                const isSelected = selectedGarmentId === item.id;
                const displayName = language === 'hi' ? item.nameHi : item.name;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectWardrobeItem(item)}
                    aria-pressed={isSelected}
                    className={`group text-left rounded-lg border overflow-hidden transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#2B4C7E] ring-1 ring-[#2B4C7E] bg-[#F4F7FB]'
                        : 'border-[#E2E5E9] bg-white hover:border-[#B6BDC7]'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full bg-[#F5F6F7] overflow-hidden flex items-center justify-center">
                      <img
                        src={item.imageUrl}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-semibold text-[#111315] truncate">{displayName}</p>
                      <p className="text-xs text-[#525866] truncate mt-0.5">
                        {item.fabric} <span aria-hidden="true">·</span> {item.color}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <input
            ref={customInputRef}
            id="custom-garment-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              void handleCustomFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {customGarmentImage ? (
            <div className="flex items-center gap-4 p-3 bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg">
              <div className="w-20 h-24 rounded-md overflow-hidden bg-white border border-[#E2E5E9] shrink-0">
                <img
                  src={customGarmentImage}
                  alt={customGarmentName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#111315] truncate">
                  {customGarmentName}
                </p>
                <p className="text-xs text-[#525866] mt-0.5 mb-3">
                  {language === 'hi' ? 'कस्टम कपड़ा चयनित' : 'Custom garment ready'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => customInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium text-[#111315] bg-white border border-[#D4D8DF] rounded-lg hover:bg-[#F1F3F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copy.changePhotoBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="garment-camera-btn"
                    onClick={() => setIsCameraOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111315] bg-white border border-[#D4D8DF] rounded-lg hover:bg-[#F1F3F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    {copy.captureGarmentBtn}
                  </button>
                  <button
                    type="button"
                    onClick={onClearCustomGarment}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#525866] hover:text-[#111315] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    {copy.removePhotoBtn}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <label
                htmlFor="custom-garment-input"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleCustomFile(e.dataTransfer.files?.[0]);
                }}
                className={`flex flex-col items-center justify-center text-center px-4 py-7 border border-dashed rounded-lg cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[#2B4C7E] bg-[#F1F5FA]'
                    : 'border-[#CFD5DD] bg-[#F8F9FA] hover:border-[#111315]'
                }`}
              >
                <span className="w-10 h-10 rounded-lg bg-white border border-[#E2E5E9] flex items-center justify-center mb-3 text-[#111315]">
                  <Upload className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-[#111315]">
                  {copy.uploadGarmentLabel}
                </span>
                <span className="text-xs text-[#525866] mt-1">{copy.uploadGarmentHint}</span>
              </label>
              <button
                type="button"
                data-testid="garment-camera-btn"
                onClick={() => setIsCameraOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#111315] bg-white border border-[#D4D8DF] rounded-lg hover:bg-[#F1F3F5] transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.captureGarmentBtn}
              </button>
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-[#111315] mb-2">
              {copy.garmentTypeLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'upper_body', label: copy.typeUpper },
                  { id: 'lower_body', label: copy.typeLower },
                  { id: 'dresses', label: copy.typeDress },
                ] as const
              ).map((option) => {
                const active = garmentType === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onGarmentTypeChange(option.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors truncate cursor-pointer ${
                      active
                        ? 'bg-[#111315] text-white border-[#111315]'
                        : 'bg-white text-[#525866] border-[#E2E5E9] hover:text-[#111315]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="garment-note-input"
              className="block text-xs font-semibold text-[#111315] mb-1.5"
            >
              {copy.garmentNoteLabel}
            </label>
            <input
              id="garment-note-input"
              type="text"
              value={garmentNote}
              onChange={(e) => onGarmentNoteChange(e.target.value)}
              placeholder={copy.garmentNotePlaceholder}
              maxLength={120}
              className="w-full px-3 py-2 text-sm bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg text-[#111315] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2B4C7E]"
            />
          </div>
        </div>
      )}

      <CameraCaptureModal
        open={isCameraOpen}
        mode="garment"
        copy={copy}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(dataUrl, label) => onCustomGarmentUpload(dataUrl, label)}
      />
    </section>
  );
};
