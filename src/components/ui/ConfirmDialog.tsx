import type { ReactNode } from 'react';
import { Sheet } from './Sheet';
import { t, useLang } from './useLang';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** red confirm button, for destructive actions (delete, reset) */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Centered confirmation modal (role="alertdialog"). Cancel is first in focus order and the safe choice. */
export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel, danger, onConfirm, onCancel }: ConfirmDialogProps) {
  const lang = useLang();
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      variant="modal"
      role="alertdialog"
      className="confirm-dialog"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>{cancelLabel ?? t(lang, 'Cancel', 'ยกเลิก')}</button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>{confirmLabel ?? t(lang, 'Confirm', 'ยืนยัน')}</button>
        </>
      }
    >
      {message && <p className="muted">{message}</p>}
    </Sheet>
  );
}
