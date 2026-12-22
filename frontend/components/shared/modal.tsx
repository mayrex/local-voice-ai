'use client';

import { useLayoutEffect, useRef } from 'react';
import { CallPill } from '@/components/app/call-pill';
import { cn } from '@/lib/utils';

interface ModalProps {
  onClose: () => void;
  /** id of the element that names the dialog (usually its heading). */
  labelledBy: string;
  /** Close on a click outside the panel. Off for forms, so a stray click never loses input. */
  dismissOnBackdrop?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Modal built on the native <dialog>: Esc, focus containment and an inert page behind it
 * come from the platform. Mount it only while open; focus returns to the opener on unmount.
 */
export function Modal({
  onClose,
  labelledBy,
  dismissOnBackdrop = false,
  className,
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    // autoFocus runs while the dialog is still closed, so it does nothing: mark the element instead.
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      dialog?.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) onClose();
      }}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto border-0 bg-transparent p-0 text-[var(--color-foreground)]',
        'backdrop:bg-black/60 backdrop:backdrop-blur-sm',
        className
      )}
    >
      {children}
      {/* The page behind is inert, its pill too: during a call she can still mute or hang up. */}
      <CallPill />
    </dialog>
  );
}
