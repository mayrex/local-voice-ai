'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Reenie_Beanie } from 'next/font/google';
import { BookOpenText } from '@phosphor-icons/react';
import { FIRST_CHORD, VOICE } from '@/components/app/finale-voice';
import type { LetterTable } from '@/components/app/letter-table';
import { LETTER } from '@/components/app/letter-text';
import { STORY_BTN, StoryNav } from '@/components/app/story-nav';
import { FINALE_MUSIC, switchAudio } from '@/lib/audio-manager';

const handwriting = Reenie_Beanie({ weight: '400', subsets: ['latin'] });

/** Seconds from "Fine" to complete darkness, where the song's first chord falls. */
const BLACKOUT = 5;

type Step = 'sealed' | 'opening' | 'reading' | 'closing' | 'closed' | 'blackout';

/** The last page of the story: a sealed letter on the album's table. */
export function LetterExperience({
  onBack,
  onFinish,
}: {
  onBack: () => void;
  onFinish: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef = useRef<LetterTable | null>(null);
  const [ready, setReady] = useState(false);
  // No WebGL on this computer: the same letter as a plain sheet.
  const [flat, setFlat] = useState(false);
  const [step, setStep] = useState<Step>('sealed');
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState<string[]>([]);

  const openLetter = useCallback(async () => {
    setPage(0);
    tableRef.current?.page(0);
    tableRef.current?.dim(1, 0.8);
    setStep('opening');
    await tableRef.current?.open();
    setStep('reading');
  }, []);

  const closeLetter = async (then: 'sealed' | 'closed') => {
    setStep('closing');
    await tableRef.current?.close();
    if (then === 'closed') tableRef.current?.dim(0.5, 1.2);
    setStep(then);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const font = handwriting.style.fontFamily;
      const [{ createLetterTable }] = await Promise.all([
        import('@/components/app/letter-table'),
        document.fonts.load(`40px ${font}`).catch(() => []),
      ]);
      if (cancelled || !canvasRef.current) return;
      const table = createLetterTable({
        canvas: canvasRef.current,
        letter: LETTER,
        font,
        reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onPick: openLetter,
      });
      tableRef.current = table;
      setPages(table.pages);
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
  }, [openLetter]);

  // Song and voice at hand before she asks for them: both have to start on time.
  useEffect(() => {
    if (step !== 'closed') return;
    const files = [FINALE_MUSIC, VOICE].map((src) => {
      const audio = new Audio(src);
      audio.preload = 'auto';
      return audio;
    });
    return () => files.forEach((audio) => audio.removeAttribute('src'));
  }, [step]);

  // Five seconds to black. An opacity: it stays with reduced motion too.
  const blackRef = useRef<HTMLDivElement>(null);
  const finished = useRef(onFinish);
  finished.current = onFinish;
  useEffect(() => {
    if (step !== 'blackout') return;
    blackRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: BLACKOUT * 1000 - 150,
      easing: 'cubic-bezier(0.45, 0, 0.7, 1)',
      fill: 'both',
    });
    const id = setTimeout(() => finished.current(), BLACKOUT * 1000);
    return () => clearTimeout(id);
  }, [step]);

  const finish = () => {
    switchAudio(FINALE_MUSIC, 0.8, FIRST_CHORD - BLACKOUT);
    tableRef.current?.dim(0, BLACKOUT * 0.8);
    setStep('blackout');
  };

  const turn = (to: number) => {
    setPage(to);
    tableRef.current?.page(to);
  };
  const last = flat || page >= pages.length - 1;
  const next = () => {
    if (step === 'sealed') {
      if (ready || flat) void openLetter();
    } else if (last) void closeLetter('closed');
    else turn(page + 1);
  };
  const back = () => {
    if (step === 'sealed') onBack();
    else if (page === 0) void closeLetter('sealed');
    else turn(page - 1);
  };

  const over = step === 'closed' || step === 'blackout';
  return (
    <div
      className="fixed inset-0 z-[100] overflow-hidden bg-[#0b0705]"
      data-blackout={step === 'blackout' ? '' : undefined}
    >
      <h2 className="sr-only">Una lettera per Annalisa</h2>

      {!flat && (
        <>
          <canvas
            ref={canvasRef}
            aria-hidden
            className="absolute inset-0 size-full transition-opacity duration-1000"
            style={{ opacity: ready ? 1 : 0 }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 transition-opacity duration-1000"
            style={{
              opacity: step === 'reading' ? 0 : 1, // not over the words
              background:
                'radial-gradient(ellipse at 46% 42%, transparent 52%, rgba(8, 4, 3, 0.62) 100%)',
            }}
          />
        </>
      )}

      {flat && step === 'reading' && (
        // Its own wheel, swipes and arrows scroll it: they don't turn the page of the story.
        <div
          tabIndex={0}
          data-own-keys
          onWheel={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className="absolute inset-x-0 top-0 bottom-17 overflow-y-auto p-6"
        >
          <div
            className="mx-auto max-w-2xl bg-[#f6f2e8] p-8 text-3xl leading-none text-[#1b2a5c]"
            style={handwriting.style}
          >
            <p>{LETTER.greeting}</p>
            <p className="my-4">{LETTER.body}</p>
            {LETTER.closing.map((line) => (
              <p key={line} className="text-right">
                {line}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* On the table the words are written on the paper itself: these are read aloud. */}
      <div className="sr-only" aria-live="polite">
        {step === 'sealed' && 'Una busta chiusa sul tavolo, con scritto «Per Annalisa».'}
        {step === 'reading' && !flat && pages[page]}
        {step === 'closed' && 'La lettera è di nuovo chiusa.'}
      </div>

      {step === 'reading' && pages.length > 1 && (
        <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-[rgba(15,10,8,0.72)] px-3 py-1.5 text-sm text-[#e8dfd0] tabular-nums max-sm:bottom-17">
          {page + 1} / {pages.length}
        </span>
      )}

      <StoryNav
        onBack={back}
        onNext={next}
        nextLabel={step === 'sealed' ? 'Apri la lettera' : last ? 'Chiudi la lettera' : 'Avanti'}
        paused={step !== 'sealed' && step !== 'reading'}
      />

      {over && (
        <div
          inert={step === 'blackout'}
          className="animate-in fade-in slide-in-from-bottom-3 absolute inset-x-0 bottom-[12vh] flex flex-col items-center gap-4 duration-700"
        >
          <button
            type="button"
            autoFocus
            onClick={finish}
            style={{
              ...STORY_BTN,
              height: '3.5rem',
              padding: '0 2.75rem',
              fontSize: '1.25rem',
              background: '#5b21b6',
            }}
          >
            Fine
          </button>
          <button
            type="button"
            onClick={() => void openLetter()}
            className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-medium text-[#e8dfd0] hover:underline"
          >
            <BookOpenText size={18} aria-hidden />
            Rileggi la lettera
          </button>
        </div>
      )}

      {step === 'blackout' && <div ref={blackRef} className="absolute inset-0 bg-black" />}
    </div>
  );
}
