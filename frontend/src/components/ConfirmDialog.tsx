import { useEffect, useRef } from 'react';

// A yes/no question in a pop-up card, e.g. "Leave this game?".
// Uses the browser's built-in <dialog>: it dims the page, keeps keyboard focus
// inside the card, and Esc (or tapping outside it) counts as "Cancel".
function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel }: {
  open: boolean; title: string; body: string; confirmLabel: string; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title"
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="confirm-card">
        <h2 id="confirm-title">{title}</h2>
        <p>{body}</p>
        <div className="confirm-buttons">
          <button type="button" className="btn btn-secondary" onClick={onCancel} autoFocus>{cancelLabel}</button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}

export default ConfirmDialog;
