'use client';

import { X } from '@phosphor-icons/react';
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
  onClose: () => void;
}

export default function MemoryOverlay({ memory, onClose }: Props) {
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
      >
        <button
          type="button"
          className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-full text-gray-300 hover:text-white"
          style={{ background: 'rgba(255,255,255,0.08)' }}
          onClick={onClose}
          aria-label="Chiudi"
        >
          <X size={16} aria-hidden />
        </button>

        {memory.has_photo && (
          <div className="mb-6 flex justify-center">
            <img
              src={memory.photoSrc ?? `/api/scrapbook/${encodeURIComponent(memory.id)}/photo`}
              alt={memory.photoAlt ?? memory.title}
              className="max-h-[60vh] max-w-full rounded-xl object-contain"
            />
          </div>
        )}

        <h2 id="memory-overlay-title" className="mb-3 pr-10 text-3xl font-bold text-violet-300">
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
