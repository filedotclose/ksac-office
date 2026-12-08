"use client";

import React, { useEffect, useMemo } from "react";

interface SignedSoftcopyViewerProps {
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
  title?: string;
  subtitle?: string;
  heightClass?: string;
  actionSlot?: React.ReactNode;
  onClose?: () => void;
}

function resolveMimeType(dataUrl: string, mimeType?: string, fileName?: string): string {
  if (mimeType && mimeType.trim()) {
    const clean = mimeType.trim().toLowerCase();
    return clean === "image/jpg" ? "image/jpeg" : clean;
  }
  const match = /^data:([^;,]+)[;,]/i.exec(dataUrl || "");
  if (match?.[1]) {
    return match[1].toLowerCase();
  }
  const lowerName = (fileName || "").toLowerCase();
  if (lowerName.endsWith(".pdf")) return "application/pdf";
  if (lowerName.endsWith(".png")) return "image/png";
  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) return "image/jpeg";
  if (lowerName.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

function dataUrlToBlobUrl(dataUrl: string, resolvedMime: string): string {
  if (!dataUrl || typeof window === "undefined") return "";
  if (!dataUrl.startsWith("data:")) return dataUrl;
  try {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return "";
    const meta = dataUrl.slice(5, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    const isBase64 = /;base64/i.test(meta);

    let bytes: Uint8Array;
    if (isBase64) {
      const binary = atob(payload.replace(/\s+/g, ""));
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
    } else {
      const decoded = decodeURIComponent(payload);
      bytes = new TextEncoder().encode(decoded);
    }

    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: resolvedMime });
    return URL.createObjectURL(blob);
  } catch {
    return "";
  }
}

export default function SignedSoftcopyViewer({
  dataUrl,
  fileName = "Signed_Approval_Copy.pdf",
  mimeType,
  title,
  subtitle,
  heightClass = "h-[650px]",
  actionSlot,
  onClose,
}: SignedSoftcopyViewerProps) {
  const resolvedMime = resolveMimeType(dataUrl, mimeType, fileName);
  const isPdf = resolvedMime === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
  const isImage = resolvedMime.startsWith("image/");

  const blobUrl = useMemo(() => dataUrlToBlobUrl(dataUrl, resolvedMime), [dataUrl, resolvedMime]);

  useEffect(() => {
    return () => {
      if (blobUrl && blobUrl.startsWith("blob:")) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  const activeSrc = blobUrl || dataUrl;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold tracking-tight text-zinc-900 truncate">
            {title || `Document: ${fileName}`}
          </h4>
          {subtitle && <p className="text-xs text-zinc-500 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSrc && (
            <a
              href={activeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              Open in New Tab
            </a>
          )}
          <a
            href={activeSrc || dataUrl}
            download={fileName}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Download Copy
          </a>
          {actionSlot}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {!activeSrc ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-8 text-center text-xs text-zinc-500">
          Unable to decode attached document preview. Use Download Copy above if available.
        </div>
      ) : isPdf ? (
        <div className={`${heightClass} w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100`}>
          <iframe title={fileName} src={activeSrc} className="h-full w-full border-0 bg-white" />
        </div>
      ) : isImage ? (
        <div className="flex justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeSrc}
            alt={fileName}
            className="max-h-[700px] w-auto rounded-lg border border-zinc-200 bg-white object-contain"
          />
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-8 text-center text-xs text-zinc-600">
          Preview unavailable for <span className="font-mono">{resolvedMime}</span>. Use Open in New Tab or Download Copy above.
        </div>
      )}
    </div>
  );
}
