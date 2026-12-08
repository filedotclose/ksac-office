"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function OfficeDialog({
  labelledBy,
  onDismiss,
  children,
}: {
  labelledBy: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(calc(100%-2rem),42rem)] max-w-none overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white p-5 text-zinc-900 backdrop:bg-zinc-950/50 sm:p-6"
    >
      {children}
    </dialog>
  );
}
