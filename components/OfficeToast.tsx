interface OfficeToastProps {
  toast: { type: "success" | "error"; text: string } | null;
  onDismiss: () => void;
}

export default function OfficeToast({ toast, onDismiss }: OfficeToastProps) {
  if (!toast) return null;
  const isError = toast.type === "error";

  return (
    <div className="fixed inset-x-3 bottom-[max(0.75rem,var(--sab))] z-[80] ms-auto flex max-w-sm items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-md sm:inset-x-6">
      <span aria-hidden="true" className={"mt-2 size-1.5 shrink-0 rounded-full " + (isError ? "bg-red-600" : "bg-zinc-800")} />
      <p role={isError ? "alert" : "status"} className="min-w-0 flex-1 py-0.5 text-sm leading-snug text-zinc-900 [overflow-wrap:anywhere]">
        {toast.text}
      </p>
      <button type="button" onClick={onDismiss} className="office-button shrink-0" aria-label="Dismiss notification">
        Dismiss
      </button>
    </div>
  );
}
