'use client';

import { useEffect, useRef, useState } from 'react';
import { Reenie_Beanie } from 'next/font/google';
import {
  CaretLeft,
  CaretRight,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from '@phosphor-icons/react';
import { ALBUM, ALBUM_DIR } from '@/components/app/album-items';
import type { PhotoTable } from '@/components/app/photo-table';
import { StoryNav } from '@/components/app/story-nav';
import { Modal } from '@/components/shared/modal';
import { duckMusic } from '@/lib/audio-manager';

// The pen the captions are written with.
const handwriting = Reenie_Beanie({ weight: '400', subsets: ['latin'] });

const TITLE = 'Album';

const ROUND_BTN =
  'pointer-events-auto flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[rgba(15,10,8,0.72)] text-white transition-colors hover:bg-[rgba(60,42,28,0.9)]';

export function PhotoAlbumExperience({
  onContinue,
  onBack,
}: {
  onContinue: () => void;
  onBack: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef = useRef<PhotoTable | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [ready, setReady] = useState(false);
  // No WebGL on this computer: the same photos as a plain list.
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const font = handwriting.style.fontFamily;
      const [{ createPhotoTable }] = await Promise.all([
        import('@/components/app/photo-table'),
        document.fonts.load(`40px ${font}`).catch(() => []),
      ]);
      if (cancelled || !canvasRef.current) return;
      tableRef.current = createPhotoTable({
        canvas: canvasRef.current,
        items: ALBUM,
        title: TITLE,
        font,
        reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onPick: (i) => {
          // The dialog gives focus back to whatever had it: the photo she took.
          buttonRefs.current[i]?.focus({ preventScroll: true });
          setOpen(i);
        },
        onVideo: setVideo,
      });
      setReady(true);
    })().catch((e) => {
      console.error(e);
      if (!cancelled) setFlat(true);
    });
    return () => {
      cancelled = true;
      tableRef.current?.dispose();
      tableRef.current = null;
    };
  }, []);

  useEffect(() => {
    tableRef.current?.show(open);
  }, [open]);

  useEffect(() => {
    if (!video) return;
    duckMusic(true, 'album');
    return () => duckMusic(false, 'album');
  }, [video]);

  const total = ALBUM.length;
  const step = (delta: number) =>
    setOpen((cur) => (cur === null ? cur : (cur + delta + total) % total));
  const item = open === null ? null : ALBUM[open];

  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-[#0b0705]">
      <h2 className="sr-only">{TITLE}</h2>

      {!flat && (
        <>
          <canvas
            ref={canvasRef}
            aria-hidden
            className="absolute inset-0 size-full transition-opacity duration-1000"
            style={{ opacity: ready ? 1 : 0 }}
          />
          {/* The room is dark around the table */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 46% 42%, transparent 52%, rgba(8, 4, 3, 0.62) 100%)',
            }}
          />
        </>
      )}

      {/* The prints for keyboard and screen readers: the canvas shows which one has the focus. */}
      <ul
        data-own-keys
        className={
          flat
            ? 'absolute inset-0 flex flex-wrap content-start justify-center gap-4 overflow-y-auto p-6 pb-24'
            : 'pointer-events-none absolute inset-0 opacity-0'
        }
      >
        {ALBUM.map((it, i) => (
          <li key={it.id} className={flat ? '' : 'absolute'}>
            <button
              type="button"
              ref={(el) => {
                buttonRefs.current[i] = el;
              }}
              aria-label={`Apri ${it.video ? 'il video' : 'la foto'} ${i + 1} di ${total}: ${it.caption}`}
              onClick={() => setOpen(i)}
              onFocus={(e) =>
                e.currentTarget.matches(':focus-visible') && tableRef.current?.point(i, true)
              }
              onBlur={() => tableRef.current?.point(null)}
            >
              {flat && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`${ALBUM_DIR}/${it.id}.jpg`} alt="" className="h-40 w-auto" />
              )}
            </button>
          </li>
        ))}
      </ul>

      <StoryNav onBack={onBack} onNext={onContinue} paused={open !== null} />

      {item && open !== null && (
        <Modal
          onClose={() => setOpen(null)}
          labelledBy="album-caption"
          className="h-dvh max-h-none w-screen max-w-none overflow-hidden backdrop:bg-transparent backdrop:backdrop-blur-none"
        >
          <div
            className={`relative flex h-dvh items-center justify-between p-4 ${flat ? 'bg-black/75' : ''}`}
            onClick={(e) => {
              // Anywhere but on a button: she puts the photo down.
              if (!(e.target as HTMLElement).closest('button')) setOpen(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') step(1);
              if (e.key === 'ArrowLeft') step(-1);
            }}
          >
            <button
              type="button"
              aria-label="Foto precedente"
              onClick={() => step(-1)}
              className={ROUND_BTN}
            >
              <CaretLeft size={22} aria-hidden />
            </button>

            {flat && (
              <div className="flex max-h-full flex-col items-center bg-[#f3efe5] p-3">
                {item.video ? (
                  <video
                    src={`${ALBUM_DIR}/${item.id}.mp4`}
                    controls
                    autoPlay
                    loop
                    className="max-h-[70vh]"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`${ALBUM_DIR}/${item.id}.jpg`}
                    alt=""
                    className="max-h-[70vh] max-w-[70vw]"
                  />
                )}
                <p
                  aria-hidden
                  className="max-w-md pt-2 text-center text-3xl leading-none text-[#1b2a5c]"
                  style={handwriting.style}
                >
                  {item.caption}
                </p>
              </div>
            )}
            {/* On the table the caption is written on the print itself: this one is read aloud. */}
            <div className="sr-only" aria-live="polite">
              <h3 id="album-caption">{item.caption}</h3>
              <p>{item.alt}</p>
            </div>

            <button
              type="button"
              aria-label="Foto successiva"
              onClick={() => step(1)}
              className={ROUND_BTN}
            >
              <CaretRight size={22} aria-hidden />
            </button>

            <button
              type="button"
              aria-label="Rimetti sul tavolo"
              title="Rimetti sul tavolo"
              data-autofocus
              onClick={() => setOpen(null)}
              className={`${ROUND_BTN} absolute top-4 right-4`}
            >
              <X size={20} aria-hidden />
            </button>

            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2">
              {video && <VideoButtons key={item.id} video={video} />}
              <span className="rounded-full bg-[rgba(15,10,8,0.72)] px-3 py-1.5 text-sm text-[#e8dfd0] tabular-nums">
                {open + 1} / {total}
              </span>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function VideoButtons({ video }: { video: HTMLVideoElement }) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh((n) => n + 1);
    const events = ['play', 'pause', 'volumechange'];
    events.forEach((e) => video.addEventListener(e, update));
    return () => events.forEach((e) => video.removeEventListener(e, update));
  }, [video]);

  return (
    <>
      <button
        type="button"
        aria-label={video.paused ? 'Riprendi il video' : 'Ferma il video'}
        onClick={() => (video.paused ? video.play().catch(() => {}) : video.pause())}
        className={ROUND_BTN}
      >
        {video.paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}
      </button>
      <button
        type="button"
        aria-label={video.muted ? 'Attiva l’audio del video' : 'Togli l’audio del video'}
        onClick={() => {
          video.muted = !video.muted;
        }}
        className={ROUND_BTN}
      >
        {video.muted ? (
          <SpeakerSlash size={18} aria-hidden />
        ) : (
          <SpeakerHigh size={18} aria-hidden />
        )}
      </button>
    </>
  );
}
