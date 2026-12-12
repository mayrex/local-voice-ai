'use client';

interface Memory {
  id: string;
  title: string;
  body: string;
  date: string | null;
  has_photo: boolean;
}

interface Props {
  memory: Memory | null;
  onClose: () => void;
}

export default function MemoryOverlay({ memory, onClose }: Props) {
  if (!memory) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center transition-opacity"
      style={{ background: 'rgba(0,0,0,0.80)' }}
      onClick={onClose}
    >
      <div
        className="relative mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-8"
        style={{ background: '#0f0f1a', border: '1px solid rgba(139,92,246,0.3)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:text-white"
          style={{ background: 'rgba(255,255,255,0.08)' }}
          onClick={onClose}
          aria-label="Chiudi"
        >
          ×
        </button>

        {/* Photo */}
        {memory.has_photo && (
          <div className="mb-6 flex justify-center">
            <img
              src={`/api/scrapbook/${memory.id}/photo`}
              alt={memory.title}
              className="max-h-[60vh] max-w-[80vw] rounded-xl object-contain"
            />
          </div>
        )}

        {/* Title */}
        <h2 className="mb-3 text-3xl font-bold text-violet-400">{memory.title}</h2>

        {/* Date */}
        {memory.date && (
          <p className="mb-4 text-sm text-gray-500">
            {new Date(memory.date).toLocaleDateString('it-IT', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        )}

        {/* Body */}
        <p className="leading-relaxed whitespace-pre-wrap text-white">{memory.body}</p>
      </div>
    </div>
  );
}
