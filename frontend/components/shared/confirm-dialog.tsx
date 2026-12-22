'use client';

import { useState } from 'react';
import { Modal } from '@/components/shared/modal';

interface ConfirmOptions {
  title: string;
  detail?: string;
  confirmLabel?: string;
}

/**
 * The site's own confirm(): `if (!(await confirm({ title }))) return;`.
 * Render `confirmDialog` once in the component that asks.
 */
export function useConfirm() {
  const [request, setRequest] = useState<
    (ConfirmOptions & { resolve: (ok: boolean) => void }) | null
  >(null);

  const confirm = (options: ConfirmOptions) =>
    new Promise<boolean>((resolve) => setRequest({ ...options, resolve }));

  const answer = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };

  const confirmDialog = request && (
    <Modal onClose={() => answer(false)} labelledBy="confirm-title" className="max-w-sm">
      <div className="rounded-xl border border-[var(--brain-border)] bg-[var(--color-card)] p-6">
        <h2
          id="confirm-title"
          className="text-base font-semibold break-words text-[var(--color-foreground)]"
        >
          {request.title}
        </h2>
        <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
          {request.detail ?? 'L’operazione non si può annullare.'}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            data-autofocus
            onClick={() => answer(false)}
            className="rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm text-[var(--color-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)]"
          >
            Annulla
          </button>
          <button
            type="button"
            onClick={() => answer(true)}
            className="rounded-lg border border-[var(--brain-error)]/50 px-4 py-2 text-sm font-medium text-[var(--brain-error)] transition-colors hover:bg-[var(--brain-error)]/10"
          >
            {request.confirmLabel ?? 'Elimina'}
          </button>
        </div>
      </div>
    </Modal>
  );

  return { confirm, confirmDialog };
}
