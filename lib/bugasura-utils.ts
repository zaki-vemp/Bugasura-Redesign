import type {
  BugasuraComment,
  BugasuraIssue,
  BugasuraStatus,
  BugasuraUser,
  CommentTreeNode,
  IssueFilters,
  IssueSeverity,
  IssueType,
} from './types';

export const DEFAULT_STATUSES: BugasuraStatus[] = [
  { name: 'New', type: 'new', color: '#0C66E4', order: 1 },
  { name: 'To Do', type: 'new', color: '#626F86', order: 2 },
  { name: 'In Progress', type: 'in_progress', color: '#D97706', order: 3 },
  { name: 'In Review', type: 'in_progress', color: '#7A5AF8', order: 4 },
  { name: 'Fixed', type: 'done', color: '#1F845A', order: 5 },
  { name: 'Closed', type: 'done', color: '#44546F', order: 6 },
];

export const ISSUE_SEVERITIES: IssueSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const ISSUE_TYPES: IssueType[] = [
  'BUG',
  'OBSERVATION',
  'QUESTION',
  'SUGGESTION',
  'IMPROVEMENT',
  'NEW FEATURE',
];

export const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

/**
 * Safely parses Bugasura's `standard_status_list` field (which can arrive
 * as a stringified JSON array or already parsed array).
 */
export function parseStatusList(raw?: string | BugasuraStatus[] | null): BugasuraStatus[] {
  if (!raw) return DEFAULT_STATUSES;
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return DEFAULT_STATUSES;
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_STATUSES;
  const normalized = parsed
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      name: String(item.name || `Status ${idx + 1}`).trim(),
      type: String(item.type || 'new'),
      color: isSafeHexColor(String(item.color || '')) ? String(item.color) : '#626F86',
      order: typeof item.order === 'number' ? item.order : idx + 1,
    }))
    .filter((item) => item.name.length > 0)
    .sort((a, b) => a.order - b.order);

  return normalized.length > 0 ? normalized : DEFAULT_STATUSES;
}

export function isSafeHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

const HTML_TAG_DETECT_RE =
  /<\/?(?:p|br|div|span|strong|b|em|i|u|s|del|strike|ul|ol|li|h[1-6]|a|code|pre|blockquote|hr)\b[^>]*>/i;

const VOID_DROP_CONTENT_RE = /<(script|style|iframe|object|embed|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#x([0-9a-fA-F]{1,6});/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#([0-9]{1,7});/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

export function hasHtmlMarkup(input?: string | null): boolean {
  if (!input) return false;
  return HTML_TAG_DETECT_RE.test(input);
}

/**
 * Safely strips HTML tags and decodes common entities from Bugasura's
 * descriptions and comments without ever using dangerouslySetInnerHTML.
 */
export function stripHtmlSafely(input?: string | null): string {
  if (!input) return '';
  const withoutDangerousBlocks = String(input).replace(VOID_DROP_CONTENT_RE, '');
  const withBreaks = withoutDangerousBlocks
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|blockquote|pre)>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<[^>]*>/g, '');
  return decodeHtmlEntities(withBreaks)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export type RichTextTag =
  | 'p'
  | 'div'
  | 'strong'
  | 'em'
  | 'u'
  | 's'
  | 'code'
  | 'pre'
  | 'blockquote'
  | 'ul'
  | 'ol'
  | 'li'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'a';

export type RichTextNode =
  | { type: 'text'; text: string }
  | { type: 'br' }
  | { type: 'hr' }
  | {
      type: 'element';
      tag: RichTextTag;
      href?: string;
      children: RichTextNode[];
    };

const TAG_ALIAS: Record<string, RichTextTag> = {
  p: 'p',
  div: 'div',
  strong: 'strong',
  b: 'strong',
  em: 'em',
  i: 'em',
  u: 'u',
  s: 's',
  del: 's',
  strike: 's',
  code: 'code',
  pre: 'pre',
  blockquote: 'blockquote',
  ul: 'ul',
  ol: 'ol',
  li: 'li',
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  h5: 'h5',
  h6: 'h6',
  a: 'a',
};

const BLOCK_TAGS = new Set<RichTextTag>([
  'p',
  'div',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
]);

function extractHrefAttr(rawAttrs: string): string | undefined {
  const match = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
  const raw = match ? (match[1] ?? match[2] ?? match[3] ?? '') : '';
  const decoded = decodeHtmlEntities(raw);
  return sanitizeExternalUrl(decoded) || undefined;
}

/**
 * Parses a Bugasura HTML string into a safe, typed AST that React can render
 * directly without ever using dangerouslySetInnerHTML.
 */
export function parseRichText(input?: string | null): RichTextNode[] {
  if (!input) return [];
  const raw = String(input);
  if (!hasHtmlMarkup(raw)) {
    return [{ type: 'text', text: decodeHtmlEntities(raw) }];
  }

  const sanitized = raw.replace(VOID_DROP_CONTENT_RE, '');
  const root: RichTextNode[] = [];
  const stack: Array<{ tag: RichTextTag; node: Extract<RichTextNode, { type: 'element' }> }> = [];

  const currentChildren = () =>
    stack.length > 0 ? stack[stack.length - 1].node.children : root;

  const tokenRe = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(sanitized)) !== null) {
    if (match.index > lastIndex) {
      const textChunk = sanitized.slice(lastIndex, match.index);
      const decoded = decodeHtmlEntities(textChunk);
      if (decoded) {
        currentChildren().push({ type: 'text', text: decoded });
      }
    }
    lastIndex = tokenRe.lastIndex;

    const full = match[0];
    if (full.startsWith('<!--')) continue;

    const isClosing = full.startsWith('</');
    const isSelfClosing = full.endsWith('/>');
    const rawTag = (match[1] || '').toLowerCase();
    const rawAttrs = match[2] || '';

    if (rawTag === 'br') {
      currentChildren().push({ type: 'br' });
      continue;
    }
    if (rawTag === 'hr') {
      currentChildren().push({ type: 'hr' });
      continue;
    }

    const mappedTag = TAG_ALIAS[rawTag];
    if (!mappedTag) continue;

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === mappedTag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    // Auto-close <p> when a block element opens, or <li> when a sibling <li> opens
    if (BLOCK_TAGS.has(mappedTag) && stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top.tag === 'p' || (mappedTag === 'li' && top.tag === 'li')) {
        stack.pop();
      }
    }

    const elem: Extract<RichTextNode, { type: 'element' }> = {
      type: 'element',
      tag: mappedTag,
      ...(mappedTag === 'a' ? { href: extractHrefAttr(rawAttrs) } : {}),
      children: [],
    };
    currentChildren().push(elem);

    if (!isSelfClosing) {
      stack.push({ tag: mappedTag, node: elem });
    }
  }

  if (lastIndex < sanitized.length) {
    const tail = decodeHtmlEntities(sanitized.slice(lastIndex));
    if (tail) currentChildren().push({ type: 'text', text: tail });
  }

  return root;
}

/**
 * Ensures links/attachments only allow safe http(s) schemes.
 */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export type AttachmentMediaKind = 'image' | 'video' | 'file';

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'avif',
  'svg',
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'webm',
  'mov',
  'm4v',
  'ogv',
  'ogg',
]);

function extractExtension(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      candidate = new URL(trimmed).pathname;
    } catch {
      candidate = trimmed.split(/[?#]/)[0] || '';
    }
  } else {
    candidate = trimmed.split(/[?#]/)[0] || '';
  }
  const lastSegment = candidate.split('/').pop() || '';
  const dotIdx = lastSegment.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === lastSegment.length - 1) return null;
  return lastSegment.slice(dotIdx + 1).toLowerCase();
}

/**
 * Classifies an attachment as an inline image, playable video, or generic file
 * by checking the attachment name first and then the URL pathname.
 */
export function getAttachmentMediaKind(att: {
  name?: string | null;
  url?: string | null;
}): AttachmentMediaKind {
  const candidates = [extractExtension(att.name), extractExtension(att.url)];
  for (const ext of candidates) {
    if (!ext) continue;
    if (IMAGE_EXTENSIONS.has(ext)) return 'image';
    if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  }
  return 'file';
}

export function parseTags(tags?: string | null): string[] {
  if (!tags) return [];
  return tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 5);
}

export function formatSeverityLabel(severity?: string): string {
  const s = (severity || 'MEDIUM').toUpperCase();
  if (s === 'CRITICAL') return 'Critical';
  if (s === 'HIGH') return 'High';
  if (s === 'LOW') return 'Low';
  return 'Medium';
}

export function formatIssueTypeLabel(type?: string): string {
  const t = (type || 'BUG').toUpperCase();
  return t
    .split(' ')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ');
}

export function getInitials(name?: string | null, email?: string | null): string {
  const source = (name?.trim() || email?.split('@')[0]?.trim() || '?');
  if (!source) return '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_PALETTE = [
  '#0C66E4',
  '#1F845A',
  '#943D73',
  '#C25100',
  '#5E4DB2',
  '#227D9B',
  '#44546F',
];

export function getAvatarColor(seed: string | number): string {
  const str = String(seed);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function formatShortDate(raw?: string | null): string {
  if (!raw) return '';
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function isIssueAssignedToUser(
  issue: BugasuraIssue,
  user?: BugasuraUser | null
): boolean {
  if (!user) return false;
  const assignees = issue.assignees || [];
  const userEmail = (user.email_id || '').trim().toLowerCase();
  return assignees.some((a) => {
    if (Number(a.user_id) === Number(user.user_id)) return true;
    if (userEmail && (a.email_id || '').trim().toLowerCase() === userEmail) return true;
    return false;
  });
}

export function formatAssigneeSummary(assignees?: BugasuraUser[] | null): string {
  const list = assignees || [];
  if (list.length === 0) return 'Unassigned';
  const displayName = (u: BugasuraUser) => {
    const raw = (u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email_id || '').trim();
    if (!raw) return 'Member';
    return raw.includes('@') ? raw.split('@')[0] : raw.split(/\s+/)[0];
  };
  if (list.length === 1) return displayName(list[0]);
  return `${displayName(list[0])} +${list.length - 1}`;
}

export function mergeMembers(...groups: Array<BugasuraUser[] | undefined>): BugasuraUser[] {
  const byKey = new Map<string, BugasuraUser>();
  for (const group of groups) {
    if (!group) continue;
    for (const member of group) {
      if (!member) continue;
      const key = member.user_id
        ? `id:${Number(member.user_id)}`
        : `email:${(member.email_id || '').trim().toLowerCase()}`;
      if (!key || key === 'email:') continue;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, member);
      } else {
        byKey.set(key, {
          ...existing,
          ...member,
          name: existing.name || member.name || [member.first_name, member.last_name].filter(Boolean).join(' '),
          email_id: existing.email_id || member.email_id,
        });
      }
    }
  }
  return Array.from(byKey.values()).sort((a, b) =>
    (a.name || a.email_id || '').localeCompare(b.name || b.email_id || '')
  );
}

export function filterAndSortIssues(
  issues: BugasuraIssue[],
  filters: IssueFilters,
  currentUser?: BugasuraUser | null
): BugasuraIssue[] {
  const q = filters.search.trim().toLowerCase();

  const filtered = issues.filter((issue) => {
    if (filters.sprintId !== 'all' && Number(issue.sprint_id) !== Number(filters.sprintId)) {
      return false;
    }
    if (
      filters.severity !== 'all' &&
      (issue.severity || '').toUpperCase() !== filters.severity.toUpperCase()
    ) {
      return false;
    }
    if (
      filters.issueType !== 'all' &&
      (issue.issue_type || '').toUpperCase() !== filters.issueType.toUpperCase()
    ) {
      return false;
    }
    if (filters.assigneeId === 'unassigned') {
      if ((issue.assignees || []).length > 0) return false;
    } else if (filters.assigneeId === 'me') {
      if (!isIssueAssignedToUser(issue, currentUser)) return false;
    } else if (filters.assigneeId !== 'all') {
      const assigned = issue.assignees || [];
      if (!assigned.some((a) => Number(a.user_id) === Number(filters.assigneeId))) {
        return false;
      }
    }
    if (q) {
      const haystack = [
        issue.issue_id,
        issue.summary,
        stripHtmlSafely(issue.description),
        issue.tags,
        issue.status,
        issue.severity,
        issue.issue_type,
        issue.sprint_name,
        issue.browser_name,
        issue.device_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'severity':
        return (
          (SEVERITY_RANK[(b.severity || '').toUpperCase()] || 0) -
          (SEVERITY_RANK[(a.severity || '').toUpperCase()] || 0)
        );
      case 'status':
        return (a.status || '').localeCompare(b.status || '');
      case 'issue_type':
        return (a.issue_type || '').localeCompare(b.issue_type || '');
      case 'created_date':
        return (b.created_date || '').localeCompare(a.created_date || '');
      case 'issue_id':
      default:
        return Number(b.issue_key) - Number(a.issue_key);
    }
  });
}

export interface IssueValidationInput {
  summary: string;
  tags?: string;
  severity?: string;
  issueType?: string;
}

export function validateIssueInput(input: IssueValidationInput): string | null {
  const summary = input.summary.trim();
  if (summary.length < 5) {
    return 'Summary must be at least 5 characters.';
  }
  if (summary.length > 500) {
    return 'Summary cannot exceed 500 characters.';
  }
  if (input.tags) {
    const tags = input.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length > 5) {
      return 'You can add up to 5 tags separated by commas.';
    }
    if (tags.some((t) => t.length > 35)) {
      return 'Each tag must be 35 characters or fewer.';
    }
  }
  if (
    input.severity &&
    !ISSUE_SEVERITIES.includes(input.severity.toUpperCase() as IssueSeverity)
  ) {
    return 'Select a valid severity (Low, Medium, High, or Critical).';
  }
  if (
    input.issueType &&
    !ISSUE_TYPES.includes(input.issueType.toUpperCase() as IssueType)
  ) {
    return 'Select a valid issue type.';
  }
  return null;
}

/**
 * Groups flat requirement comments (with `parent_comment_id`) into a threaded tree.
 */
export function buildCommentTree(comments: BugasuraComment[]): CommentTreeNode[] {
  const map = new Map<number, CommentTreeNode>();
  const roots: CommentTreeNode[] = [];

  for (const c of comments) {
    map.set(Number(c.comment_id), { ...c, replies: [] });
  }

  for (const node of map.values()) {
    const parentId = node.parent_comment_id ? Number(node.parent_comment_id) : null;
    if (parentId && map.has(parentId)) {
      map.get(parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export function flattenFolders(
  folders: Array<{ id: number; name: string; parent_id: number | null; children?: unknown[] }>,
  depth = 0
): Array<{ id: number; name: string; depth: number }> {
  const out: Array<{ id: number; name: string; depth: number }> = [];
  for (const f of folders) {
    out.push({ id: f.id, name: f.name, depth });
    if (Array.isArray(f.children) && f.children.length > 0) {
      out.push(
        ...flattenFolders(
          f.children as Array<{
            id: number;
            name: string;
            parent_id: number | null;
            children?: unknown[];
          }>,
          depth + 1
        )
      );
    }
  }
  return out;
}

export function isDeletedComment(comment: BugasuraComment): boolean {
  if (comment.is_deleted === 1) return true;
  if (comment.comment_template && comment.comment_template.includes('comment_deleted_by')) {
    return true;
  }
  const plain = stripHtmlSafely(comment.comment).toLowerCase();
  return plain.startsWith('this comment is deleted by');
}

export function isSystemComment(comment: BugasuraComment): boolean {
  if (comment.is_system_comment === 1) return true;
  if (comment.comment_template && !isDeletedComment(comment)) return true;
  return false;
}
