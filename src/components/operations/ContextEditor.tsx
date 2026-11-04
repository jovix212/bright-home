"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";

// Native modal dialogs provide focus trapping and inert background content.
// Never open another editor while this one is active.
let activeEditor: HTMLDialogElement | null = null;

export function ContextEditor({ open, title, description, onRequestClose, returnFocus,
  dirty = false, pending = false, children, layout = "scroll" }: {
  open: boolean;
  title: string;
  description?: string;
  onRequestClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  dirty?: boolean;
  pending?: boolean;
  children: ReactNode;
  layout?: "scroll" | "form";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [discard, setDiscard] = useState(false);
  const titleId = useId(), descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    if (activeEditor && activeEditor !== element) {
      throw new Error("Close the current context editor before opening another.");
    }
    const trigger = returnFocus?.current ?? document.activeElement;
    activeEditor = element;
    element.showModal();
    heading.current?.focus();
    return () => {
      element.close();
      if (activeEditor === element) activeEditor = null;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open, returnFocus]);

  useEffect(() => {
    if (!open || (!dirty && !pending)) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [open, dirty, pending]);

  function requestClose() {
    if (pending) return;
    if (dirty) setDiscard(true);
    else onRequestClose();
  }

  return <dialog ref={dialog} aria-labelledby={titleId}
    aria-describedby={description ? descriptionId : undefined}
    className="fixed inset-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none border-0 bg-surface p-0 text-foreground backdrop:bg-black/35 sm:max-w-xl"
    onClose={() => setDiscard(false)}
    onCancel={event => { event.preventDefault(); requestClose(); }}>
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-start justify-between gap-4 border-b border-border p-5">
        <div className="min-w-0"><h2 ref={heading} id={titleId} tabIndex={-1} className="text-xl font-semibold outline-none">{title}</h2>
          {description && <p id={descriptionId} className="mt-1 text-sm text-muted">{description}</p>}</div>
        <button type="button" className="ops-button-secondary" disabled={pending} onClick={requestClose}>Close</button>
      </header>
      <div className={layout === "form" ? "flex min-h-0 flex-1 flex-col" : "min-h-0 flex-1 overflow-y-auto p-5"}>
        {(discard || pending) && <div className={layout === "form" ? "shrink-0 px-5 pt-4" : undefined}>
        {discard && <div role="alert" className="mb-5 rounded-lg border border-border-strong p-4">
          <p className="text-sm">Discard unsaved changes?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="ops-button-secondary" onClick={() => setDiscard(false)}>Keep editing</button>
            <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => { setDiscard(false); onRequestClose(); }}>Discard changes</button>
          </div>
        </div>}
        {pending && <p role="status" className="ops-note mb-3">Saving changes… Keep this editor open until the result appears.</p>}
        </div>}
        {open && children}
      </div>
    </div>
  </dialog>;
}
