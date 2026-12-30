'use client';

import type { ReactNode } from 'react';
import { hasHtmlMarkup, parseRichText, type RichTextNode } from '@/lib/bugasura-utils';

interface SafeRichTextProps {
  content?: string | null;
  placeholder?: string;
  className?: string;
}

function renderNodes(nodes: RichTextNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === 'text') {
      return node.text;
    }
    if (node.type === 'br') {
      return <br key={key} />;
    }
    if (node.type === 'hr') {
      return <hr key={key} className="my-3 border-[#EBECF0]" />;
    }

    const children = renderNodes(node.children, key);

    switch (node.tag) {
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-[#172B4D]">
            {children}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {children}
          </em>
        );
      case 'u':
        return (
          <u key={key} className="underline">
            {children}
          </u>
        );
      case 's':
        return (
          <s key={key} className="line-through text-[#626F86]">
            {children}
          </s>
        );
      case 'code':
        return (
          <code
            key={key}
            className="rounded bg-[#F1F2F4] px-1 py-0.5 font-mono text-[0.85em] text-[#172B4D]"
          >
            {children}
          </code>
        );
      case 'pre':
        return (
          <pre
            key={key}
            className="my-2 overflow-x-auto rounded-md bg-[#F7F8F9] border border-[#EBECF0] p-3 font-mono text-xs leading-relaxed text-[#172B4D]"
          >
            {children}
          </pre>
        );
      case 'blockquote':
        return (
          <blockquote
            key={key}
            className="my-2 border-l-2 border-[#0C66E4]/50 pl-3 italic text-[#44546F]"
          >
            {children}
          </blockquote>
        );
      case 'ul':
        return (
          <ul key={key} className="my-2 list-disc pl-5 space-y-1">
            {children}
          </ul>
        );
      case 'ol':
        return (
          <ol key={key} className="my-2 list-decimal pl-5 space-y-1">
            {children}
          </ol>
        );
      case 'li':
        return <li key={key}>{children}</li>;
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        return (
          <p key={key} className="mt-3 mb-1 font-semibold text-[#172B4D]">
            {children}
          </p>
        );
      case 'a':
        if (node.href) {
          return (
            <a
              key={key}
              href={node.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[#0C66E4] underline hover:text-[#0055CC]"
            >
              {children}
            </a>
          );
        }
        return <span key={key}>{children}</span>;
      case 'p':
      case 'div':
      default:
        return (
          <p key={key} className="mb-2 last:mb-0">
            {children}
          </p>
        );
    }
  });
}

export function SafeRichText({
  content,
  placeholder = 'Add steps to reproduce or context...',
  className = '',
}: SafeRichTextProps) {
  const raw = content || '';
  if (!raw.trim()) {
    return <span className="text-[#8590A2]">{placeholder}</span>;
  }

  if (!hasHtmlMarkup(raw)) {
    return (
      <div className={`whitespace-pre-wrap break-words ${className}`}>
        {raw}
      </div>
    );
  }

  const nodes = parseRichText(raw);
  return <div className={`break-words ${className}`}>{renderNodes(nodes, 'rt')}</div>;
}
