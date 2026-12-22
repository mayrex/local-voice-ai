'use client';

import { CaretLeft, CaretRight, X } from '@phosphor-icons/react';
import { Modal } from '@/components/shared/modal';

interface Memory {
  id: string;
  title: string;
  body: string;
  date: string | null;
  has_photo: boolean;
  /** Static image to show instead of the scrapbook API photo (story stations). */
  photoSrc?: string;
  /** Description of photoSrc; falls back to the title. */
  photoAlt?: string;
}

interface Props {
  memory: Memory | null;
  /** Opens the previous (-1) or next (1) memory. */
  onStep: (delta: number) => void;
  onClose: () => void;
}

const ICON_BTN =
  'flex size-9 items-center justify-center rounded-full bg-white/[0.08] text-gray-300 hover:text-white';

export default function MemoryOverlay({ memory, onStep, onClose }: Props) {
  if (!memory) return null;

  return (
    <Modal
      onClose={onClose}
      labelledBy="memory-overlay-title"
      dismissOnBackdrop
      className="max-w-2xl backdrop:bg-black/80"
    >
      <article
        className="relative max-h-[90vh] w-full overflow-y-auto rounded-2xl p-8"
        style={{ background: '#0f0f1a', border: '1px solid rgba(139,92,246,0.3)' }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onStep(1);
          if (e.key === 'ArrowLeft') onStep(-1);
        }}
      >
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            className={ICON_BTN}
            onClick={() => onStep(-1)}
            aria-label="Ricordo precedente"
          >
            <CaretLeft size={16} aria-hidden />
          </button>
          <button
            type="button"
            className={ICON_BTN}
            onClick={() => onStep(1)}
            aria-label="Ricordo successivo"
          >
            <CaretRight size={16} aria-hidden />
          </button>
          <button
            type="button"
            className={`${ICON_BTN} ml-auto`}
            data-autofocus
            onClick={onClose}
            aria-label="Chiudi"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        {memory.has_photo && (
          <div className="mb-6 flex justify-center">
            <img
              src={memory.photoSrc ?? `/api/scrapbook/${encodeURIComponent(memory.id)}/photo`}
              alt={memory.photoAlt ?? memory.title}
              className="max-h-[60vh] max-w-full rounded-xl object-contain"
            />
          </div>
        )}

        <h2
          id="memory-overlay-title"
          aria-live="polite"
          className="mb-3 text-3xl font-bold text-violet-300"
        >
          {memory.title}
        </h2>

        {memory.date && (
          <p className="mb-4 text-sm text-gray-400">
            {new Date(memory.date).toLocaleDateString('it-IT', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        )}

        <p className="leading-relaxed whitespace-pre-wrap text-white">{memory.body}</p>
      </article>
    </Modal>
  );
}
