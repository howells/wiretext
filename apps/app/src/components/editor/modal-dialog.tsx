"use client";

import type { ReactNode } from "react";
import { useEffect, useEffectEvent, useRef } from "react";

interface ModalDialogProps {
  ariaLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  onDialogClose?: () => void;
  open: boolean;
  subtitle?: ReactNode;
  title: ReactNode;
  widthClass?: string;
}

export const ModalDialog = ({
  ariaLabel,
  children,
  footer,
  onClose,
  onDialogClose,
  open,
  subtitle,
  title,
  widthClass = "w-[480px]",
}: ModalDialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeFromBackdrop = useEffectEvent(() => {
    onClose();
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const handleClick = (e: MouseEvent) => {
      if (e.target === dialog) {
        closeFromBackdrop();
      }
    };
    dialog?.addEventListener("click", handleClick);
    return () => {
      dialog?.removeEventListener("click", handleClick);
    };
  }, []);

  return (
    <dialog
      aria-label={ariaLabel}
      className={`touch-targets max-h-[80vh] compact:m-auto ${widthClass} flex-col rounded-lg border border-border bg-surface p-0 backdrop:bg-black/60 open:flex`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onDialogClose}
      ref={dialogRef}
    >
      <div className="flex items-center justify-between border-border border-b px-5 py-4">
        <div>
          <h2 className="font-mono text-base text-text">{title}</h2>
          {subtitle !== undefined && (
            <p className="mt-0.5 text-[11px] text-text-dim">{subtitle}</p>
          )}
        </div>
        <button
          aria-label="Close dialog"
          className="text-text-dim hover:text-text"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </div>

      {children}

      {footer}
    </dialog>
  );
};
