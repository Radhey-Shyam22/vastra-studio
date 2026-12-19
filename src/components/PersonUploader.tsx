import React, { useRef, useState } from 'react';
import { Camera, Upload, X, User } from 'lucide-react';
import type { LanguageCode, SampleModel } from '../utils/tryonLogic';
import type { TranslationCopy } from '../data/translations';
import { fileToResizedDataUrl } from '../utils/imageClient';
import { CameraCaptureModal } from './CameraCaptureModal';

interface PersonUploaderProps {
  personImage: string | null;
  personLabel: string;
  sampleModels: SampleModel[];
  language: LanguageCode;
  copy: TranslationCopy;
  onSelectPerson: (imageUrl: string, label: string) => void;
  onClearPerson: () => void;
  onUploadError: (message: string) => void;
}

export const PersonUploader: React.FC<PersonUploaderProps> = ({
  personImage,
  personLabel,
  sampleModels,
  language,
  copy,
  onSelectPerson,
  onClearPerson,
  onUploadError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onUploadError(
        language === 'hi'
          ? 'कृपया JPG, PNG या WebP फ़ोटो फ़ाइल चुनें।'
          : 'Please choose a JPG, PNG, or WebP image file.',
      );
      return;
    }
    try {
      const resized = await fileToResizedDataUrl(file, 1280);
      onSelectPerson(resized, file.name.replace(/\.[^.]+$/, '') || 'My Photo');
    } catch {
      onUploadError(
        language === 'hi' ? 'फ़ोटो लोड नहीं हो सकी।' : 'Could not read the selected image.',
      );
    }
  };

  return (
    <section
      aria-labelledby="step-person-heading"
      className="bg-white border border-[#E2E5E9] rounded-xl p-5"
    >
      <div className="flex items-baseline justify-between gap-4 mb-1">
        <h2
          id="step-person-heading"
          className="text-lg font-semibold tracking-tight text-[#111315]"
        >
          {copy.step1Title}
        </h2>
        {personImage && (
          <button
            type="button"
            onClick={onClearPerson}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] hover:text-[#111315] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            {copy.removePhotoBtn}
          </button>
        )}
      </div>
      <p className="text-xs text-[#525866] mb-4">{copy.step1Hint}</p>

      <input
        ref={fileInputRef}
        id="person-photo-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {personImage ? (
        <div className="flex items-center gap-4 p-3 bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg">
          <div className="w-20 h-24 rounded-md overflow-hidden bg-[#ECEEF1] shrink-0 flex items-center justify-center">
            <img
              src={personImage}
              alt={personLabel}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#111315] truncate">{personLabel}</p>
            <p className="text-xs text-[#525866] mt-0.5 mb-3">
              {language === 'hi' ? 'ट्राई-ऑन के लिए तैयार' : 'Ready for virtual fitting'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111315] bg-white border border-[#D4D8DF] rounded-lg hover:bg-[#F1F3F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.changePhotoBtn}
              </button>
              <button
                type="button"
                data-testid="person-camera-btn"
                onClick={() => setIsCameraOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111315] bg-white border border-[#D4D8DF] rounded-lg hover:bg-[#F1F3F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                {copy.takePhotoBtn}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <label
          htmlFor="person-photo-input"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFile(e.dataTransfer.files?.[0]);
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
          <span className="text-sm font-semibold text-[#111315]">{copy.uploadPersonBtn}</span>
          <span className="text-xs text-[#525866] mt-1">
            {language === 'hi'
              ? 'यहाँ फ़ोटो खींचकर छोड़ें या क्लिक करें'
              : 'Drag and drop a portrait, or click to browse'}
          </span>
        </label>
          <button
            type="button"
            data-testid="person-camera-btn"
            onClick={() => setIsCameraOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#111315] bg-white border border-[#D4D8DF] rounded-lg hover:bg-[#F1F3F5] transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            {copy.takePhotoBtn}
          </button>
        </div>
      )}

      <div className="mt-4 pt-4 border-t border-[#ECEEF1]">
        <p className="text-xs font-medium text-[#525866] mb-2.5">{copy.sampleModelsLabel}</p>
        <div className="grid grid-cols-2 gap-3">
          {sampleModels.map((model) => {
            const isSelected = personImage === model.imageUrl;
            const displayName = language === 'hi' ? model.labelHi : model.label;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => onSelectPerson(model.imageUrl, displayName)}
                aria-pressed={isSelected}
                className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#2B4C7E] bg-[#F4F7FB] ring-1 ring-[#2B4C7E]'
                    : 'border-[#E2E5E9] bg-white hover:border-[#B6BDC7]'
                }`}
              >
                <div className="w-11 h-14 rounded-md overflow-hidden bg-[#F1F3F5] shrink-0 flex items-center justify-center">
                  <img
                    src={model.imageUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3 h-3 text-[#525866] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold text-[#111315] truncate">
                      {displayName}
                    </span>
                  </div>
                  <span className="block text-[11px] text-[#525866] truncate mt-0.5">
                    {model.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <CameraCaptureModal
        open={isCameraOpen}
        mode="person"
        copy={copy}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(dataUrl, label) => onSelectPerson(dataUrl, label)}
      />
    </section>
  );
};
