'use client';

import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bug,
  ChevronsUp,
  Equal,
  Eye,
  HelpCircle,
  Lightbulb,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  getAvatarColor,
  getInitials,
} from '@/lib/bugasura-utils';

export function IssueTypeIcon({
  type,
  showLabel = false,
}: {
  type?: string;
  showLabel?: boolean;
}) {
  const normalized = (type || 'BUG').toUpperCase();
  let icon = <Bug className="h-3.5 w-3.5 text-[#DE350B]" aria-hidden="true" />;
  if (normalized === 'IMPROVEMENT') {
    icon = <TrendingUp className="h-3.5 w-3.5 text-[#0C66E4]" aria-hidden="true" />;
  } else if (normalized === 'NEW FEATURE') {
    icon = <Sparkles className="h-3.5 w-3.5 text-[#1F845A]" aria-hidden="true" />;
  } else if (normalized === 'QUESTION') {
    icon = <HelpCircle className="h-3.5 w-3.5 text-[#5E4DB2]" aria-hidden="true" />;
  } else if (normalized === 'SUGGESTION') {
    icon = <Lightbulb className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />;
  } else if (normalized === 'OBSERVATION') {
    icon = <Eye className="h-3.5 w-3.5 text-[#44546F]" aria-hidden="true" />;
  }

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
      {icon}
      {showLabel ? (
        <span className="text-xs font-medium text-[#44546F]">
          {formatIssueTypeLabel(normalized)}
        </span>
      ) : null}
    </span>
  );
}

export function SeverityIndicator({
  severity,
  compact = false,
}: {
  severity?: string;
  compact?: boolean;
}) {
  const s = (severity || 'MEDIUM').toUpperCase();
  let icon = <Equal className="h-3.5 w-3.5 text-[#0C66E4]" aria-hidden="true" />;
  let textClass = 'text-[#44546F]';

  if (s === 'CRITICAL') {
    icon = <ChevronsUp className="h-3.5 w-3.5 text-[#DE350B]" aria-hidden="true" />;
    textClass = 'text-[#AE2A19]';
  } else if (s === 'HIGH') {
    icon = <ArrowUp className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />;
    textClass = 'text-[#974F0C]';
  } else if (s === 'LOW') {
    icon = <ArrowDown className="h-3.5 w-3.5 text-[#1F845A]" aria-hidden="true" />;
    textClass = 'text-[#216E4E]';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${textClass}`}
      title={`Severity: ${formatSeverityLabel(s)}`}
    >
      {icon}
      {!compact ? <span>{formatSeverityLabel(s)}</span> : null}
    </span>
  );
}

export function InlineErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-md border border-[#FFD5D2] bg-[#FFECEB] px-3.5 py-2.5 text-sm text-[#AE2A19]"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold text-[#AE2A19] underline-offset-2 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}

export function AvatarCircle({
  name,
  email,
  size = 'sm',
}: {
  name?: string | null;
  email?: string | null;
  size?: 'xs' | 'sm' | 'md';
}) {
  const label = name || email || 'User';
  const initials = getInitials(name, email);
  const bg = getAvatarColor(email || name || 'user');
  const dims =
    size === 'xs'
      ? 'h-[22px] w-[22px] text-[10px]'
      : size === 'md'
        ? 'h-8 w-8 text-xs'
        : 'h-6 w-6 text-[10px]';

  return (
    <span
      title={label}
      aria-label={label}
      style={{ backgroundColor: bg }}
      className={`inline-flex ${dims} shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white`}
    >
      {initials}
    </span>
  );
}
