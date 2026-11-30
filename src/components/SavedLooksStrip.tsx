import React from 'react';
import { Download, Trash2 } from 'lucide-react';
import { buildTryOnDownloadFilename } from '../utils/tryonLogic';
import type { TranslationCopy } from '../data/translations';
import { downloadDataUrlAsFormat } from '../utils/imageClient';

export interface SavedLook {
  id: string;
  createdAt: number;
  personImage: string;
  personLabel: string;
  garmentImage: string;
  garmentLabel: string;
  resultImage: string;
  engineUsed: string;
}

interface SavedLooksStripProps {
  looks: SavedLook[];
  copy: TranslationCopy;
  onOpenLook: (look: SavedLook) => void;
  onDeleteLook: (id: string) => void;
}

export const SavedLooksStrip: React.FC<SavedLooksStripProps> = ({
  looks,
  copy,
  onOpenLook,
  onDeleteLook,
}) => {
  return (
    <section id="looks-section" aria-labelledby="saved-looks-heading" className="pt-12">
      <div className="flex items-baseline justify-between gap-4 mb-5">
        <h2
          id="saved-looks-heading"
          className="text-2xl font-semibold tracking-tight text-[#111315]"
        >
          {copy.looksTitle}
        </h2>
        <span className="text-xs font-medium text-[#525866] tabular-nums">
          {looks.length}
        </span>
      </div>

      {looks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D4D8DF] bg-white px-6 py-10 text-center">
          <p className="text-sm text-[#525866] max-w-md mx-auto">{copy.looksEmpty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {looks.map((look) => (
            <article
              key={look.id}
              className="rounded-xl border border-[#E2E5E9] bg-white overflow-hidden flex flex-col"
            >
              <div className="aspect-[3/4] w-full bg-[#F1F3F5] overflow-hidden">
                <img
                  src={look.resultImage}
                  alt={`${look.personLabel} wearing ${look.garmentLabel}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#111315] truncate">
                    {look.garmentLabel}
                  </p>
                  <p className="text-xs text-[#525866] truncate mt-0.5">
                    {look.personLabel} <span aria-hidden="true">·</span>{' '}
                    {new Date(look.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenLook(look)}
                    className="flex-1 px-3 py-1.5 text-xs font-semibold text-[#111315] bg-[#F1F3F5] rounded-lg hover:bg-[#E2E5E9] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copy.openLookBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const filename = buildTryOnDownloadFilename(
                        look.garmentLabel,
                        look.createdAt,
                        'png',
                      );
                      void downloadDataUrlAsFormat(look.resultImage, filename, 'png');
                    }}
                    aria-label={`${copy.downloadBtn} ${look.garmentLabel}`}
                    className="p-1.5 text-[#111315] bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg hover:bg-[#F1F3F5] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLook(look.id)}
                    aria-label={`${copy.deleteLookBtn} ${look.garmentLabel}`}
                    className="p-1.5 text-[#525866] bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg hover:text-[#991B1B] hover:border-[#F2C6C2] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
