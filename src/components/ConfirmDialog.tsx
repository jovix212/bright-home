"use client";

import { useRef } from "react";

export function ConfirmSubmit({
  message,
  confirmLabel = "Delete",
  children,
  className,
  style,
}: {
  message: string;
  confirmLabel?: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <>
      <button type="button" className={className} style={style} onClick={() => dialogRef.current?.showModal()}>
        {children}
      </button>
      <dialog
        ref={dialogRef}
        className="m-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 max-w-sm w-full backdrop:bg-black/40 text-[var(--foreground)]"
      >
        <p className="text-sm">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="px-3 py-2 rounded-lg text-sm border border-[var(--border)]"
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="px-3 py-2 rounded-lg text-sm text-white"
            style={{ background: "var(--danger)" }}
            onClick={() => {
              dialogRef.current?.close();
              (dialogRef.current?.closest("form") ?? formRef.current)?.requestSubmit();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
