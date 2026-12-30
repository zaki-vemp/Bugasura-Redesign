'use client';

import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Film,
  Image as ImageIcon,
  Maximize2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import { getAttachmentMediaKind, sanitizeExternalUrl } from '@/lib/bugasura-utils';
import type { BugasuraAttachment } from '@/lib/types';

interface AttachmentGalleryProps {
  attachments: BugasuraAttachment[];
  onDelete: (fileName: string) => void;
}

export function AttachmentGallery({ attachments, onDelete }: AttachmentGalleryProps) {
  const [failedKeys, setFailedKeys] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<{ name: string; url: string } | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setLightbox(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [lightbox]);

  const markFailed = (key: string) => {
    setFailedKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  if (attachments.length === 0) return null;

  const mediaAttachments: Array<{
    att: BugasuraAttachment;
    key: string;
    safeHref: string;
    kind: 'image' | 'video';
  }> = [];
  const fileAttachments: Array<{
    att: BugasuraAttachment;
    key: string;
    safeHref: string | null;
    kind: 'image' | 'video' | 'file';
  }> = [];

  attachments.forEach((att, idx) => {
    const key = `${att.name}:${att.url || idx}`;
    const safeHref = sanitizeExternalUrl(att.url);
    const kind = getAttachmentMediaKind(att);
    if (safeHref && !failedKeys[key] && (kind === 'image' || kind === 'video')) {
      mediaAttachments.push({ att, key, safeHref, kind });
    } else {
      fileAttachments.push({ att, key, safeHref, kind });
    }
  });

  return (
    <div>
      <h3 className="text-xs font-bold text-[#44546F] mb-2">
        Attachments ({attachments.length})
      </h3>

      {mediaAttachments.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {mediaAttachments.map(({ att, key, safeHref, kind }) => (
            <figure
              key={key}
              className="group flex flex-col overflow-hidden rounded-md border border-[#E2E5E9] bg-white"
            >
              {kind === 'image' ? (
                <button
                  type="button"
                  onClick={() => setLightbox({ name: att.name, url: safeHref })}
                  aria-label={`Preview image ${att.name}`}
                  className="relative flex h-44 w-full items-center justify-center overflow-hidden bg-[#F7F8F9] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0C66E4]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={safeHref}
                    alt={att.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => markFailed(key)}
                    className="h-full w-full object-contain transition-transform duration-150 group-hover:scale-[1.02]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 rounded bg-[#091E42]/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </span>
                </button>
              ) : (
                <div className="relative flex h-44 w-full items-center justify-center bg-black">
                  <video
                    src={safeHref}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={`Video attachment ${att.name}`}
                    onError={() => markFailed(key)}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}

              <figcaption className="flex items-center justify-between gap-2 border-t border-[#EBECF0] px-2.5 py-2 text-xs">
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#0C66E4] hover:underline"
                >
                  {kind === 'video' ? (
                    <Film className="h-3.5 w-3.5 shrink-0 text-[#626F86]" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#626F86]" aria-hidden="true" />
                  )}
                  <span className="truncate">{att.name}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => onDelete(att.name)}
                  aria-label={`Delete attachment ${att.name}`}
                  className="shrink-0 rounded p-1 text-[#626F86] hover:bg-[#FFECEB] hover:text-[#AE2A19] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}

      {fileAttachments.length > 0 ? (
        <ul
          className={`divide-y divide-[#EBECF0] rounded-md border border-[#E2E5E9] ${
            mediaAttachments.length > 0 ? 'mt-3' : ''
          }`}
        >
          {fileAttachments.map(({ att, key, safeHref, kind }) => (
            <li
              key={key}
              className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {kind === 'video' ? (
                  <Film className="h-3.5 w-3.5 text-[#626F86] shrink-0" aria-hidden="true" />
                ) : kind === 'image' ? (
                  <ImageIcon className="h-3.5 w-3.5 text-[#626F86] shrink-0" aria-hidden="true" />
                ) : (
                  <Paperclip className="h-3.5 w-3.5 text-[#626F86] shrink-0" aria-hidden="true" />
                )}
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 truncate font-medium text-[#0C66E4] hover:underline"
                  >
                    <span className="truncate">{att.name}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="truncate font-medium text-[#172B4D]">{att.name}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDelete(att.name)}
                aria-label={`Delete attachment ${att.name}`}
                className="rounded p-1 text-[#626F86] hover:bg-[#FFECEB] hover:text-[#AE2A19] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {lightbox ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${lightbox.name}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#091E42]/80 p-4 sm:p-8"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightbox(null);
          }}
        >
          <div className="relative flex max-h-[92vh] max-w-[92vw] flex-col overflow-hidden rounded-lg border border-[#38414A] bg-[#1D2125] shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-[#38414A] px-4 py-2.5 text-xs text-white">
              <span className="truncate font-medium">{lightbox.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={lightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#85B8FF] hover:bg-white/10"
                >
                  <span>Open original</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Close image preview"
                  className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-[#101214] p-3 overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.url}
                alt={lightbox.name}
                referrerPolicy="no-referrer"
                className="max-h-[80vh] max-w-[85vw] object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
