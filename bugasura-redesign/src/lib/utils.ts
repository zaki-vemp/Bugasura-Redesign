import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraStatus,
  BugasuraUser,
  CommentTreeNode,
  IssueFilters,
} from '../types/bugasura';
import { AVATAR_PALETTE } from '../theme/tokens';

export const ISSUE_SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;
export const ISSUE_TYPES = ['BUG', 'ENHANCEMENT', 'TASK', 'STORY'] as const;

export const DEFAULT_STATUSES: BugasuraStatus[] = [
  { name: 'New', type: 'open', color: '#0C66E4', order: 1 },
  { name: 'In Progress', type: 'in_progress', color: '#E2B203', order: 2 },
  { name: 'Fixed', type: 'done', color: '#1F845A', order: 3 },
  { name: 'Closed', type: 'closed', color: '#626F86', order: 4 },
];

const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export function formatSeverityLabel(value?: string): string {
  const s = (value || 'MEDIUM').trim().toUpperCase();
  if (!s) return 'Medium';
  return s.charAt(0) + s.slice(1).toLowerCase();
}

export function formatIssueTypeLabel(value?: string): string {
  const t = (value || 'BUG').trim().toUpperCase();
  if (!t) return 'Bug';
  return t.charAt(0) + t.slice(1).toLowerCase();
}

export function getDisplayName(user?: BugasuraUser | null): string {
  if (!user) return 'Member';
  return (
    user.name ||
    [user.first_name, user.last_name].filter(Boolean).join(' ') ||
    user.email_id ||
    'Member'
  );
}

export function getInitials(name?: string, email?: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function parseTags(tags?: string): string[] {
  if (!tags) return [];
  return tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function stripHtmlSafely(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isValidHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export type MediaKind = 'image' | 'video' | 'file';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|avif|svg)(\?.*)?$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv|ogg|3gp|mkv)(\?.*)?$/i;

export function getAttachmentMediaKind(att: BugasuraAttachment): MediaKind {
  const mime = (att.mime_type || att.file_type || '').toLowerCase();
  const target = (att.file_name || att.file_url || att.url || '').toLowerCase();
  if (mime.startsWith('image/') || IMAGE_EXT.test(target)) return 'image';
  if (mime.startsWith('video/') || VIDEO_EXT.test(target)) return 'video';
  return 'file';
}

export function getAttachmentUrl(att: BugasuraAttachment): string | null {
  const raw = att.file_url || att.url || '';
  return isValidHttpUrl(raw) ? raw : null;
}

export function isIssueAssignedToUser(
  issue: BugasuraIssue,
  user?: BugasuraUser | null
): boolean {
  if (!user) return false;
  const userEmail = (user.email_id || '').trim().toLowerCase();
  return (issue.assignees || []).some((a) => {
    if (Number(a.user_id) === Number(user.user_id)) return true;
    const assigneeEmail = (a.email_id || '').trim().toLowerCase();
    return Boolean(userEmail && assigneeEmail && userEmail === assigneeEmail);
  });
}

export function formatAssigneeSummary(assignees?: BugasuraUser[]): string {
  if (!assignees || assignees.length === 0) return 'Unassigned';
  const first = getDisplayName(assignees[0]);
  if (assignees.length === 1) return first;
  return `${first} +${assignees.length - 1}`;
}

export function filterAndSortIssues(
  issues: BugasuraIssue[],
  filters: IssueFilters,
  currentUser: BugasuraUser | null
): BugasuraIssue[] {
  const query = filters.search.trim().toLowerCase();
  const filtered = issues.filter((issue) => {
    if (query) {
      const hay = `${issue.issue_id || ''} ${issue.summary || ''} ${issue.tags || ''} ${
        issue.description || ''
      }`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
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
    if (filters.assigneeId === 'me') {
      if (!isIssueAssignedToUser(issue, currentUser)) return false;
    } else if (filters.assigneeId === 'unassigned') {
      if ((issue.assignees || []).length > 0) return false;
    } else if (filters.assigneeId !== 'all') {
      const target = Number(filters.assigneeId);
      if (!(issue.assignees || []).some((a) => Number(a.user_id) === target)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'status') {
      return (a.status || '').localeCompare(b.status || '');
    }
    if (filters.sortBy === 'severity') {
      const ra = SEVERITY_RANK[(a.severity || 'MEDIUM').toUpperCase()] ?? 2;
      const rb = SEVERITY_RANK[(b.severity || 'MEDIUM').toUpperCase()] ?? 2;
      return ra - rb;
    }
    if (filters.sortBy === 'created_date') {
      return (b.created_date || '').localeCompare(a.created_date || '');
    }
    return Number(b.issue_key) - Number(a.issue_key);
  });
}

export function isSystemComment(c: BugasuraComment): boolean {
  return (c.comment_type || '').toLowerCase() === 'system';
}

export function isDeletedComment(c: BugasuraComment): boolean {
  return c.is_deleted === 1;
}

export function buildCommentTree(comments: BugasuraComment[]): CommentTreeNode[] {
  const byId = new Map<number, CommentTreeNode>();
  const roots: CommentTreeNode[] = [];
  for (const c of comments) {
    byId.set(c.comment_id, { ...c, replies: [] });
  }
  for (const node of byId.values()) {
    if (node.parent_comment_id && byId.has(node.parent_comment_id)) {
      byId.get(node.parent_comment_id)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function flattenFolders(
  folders: BugasuraFolder[],
  depth = 0
): Array<{ id: number; name: string; depth: number }> {
  const out: Array<{ id: number; name: string; depth: number }> = [];
  for (const f of folders) {
    out.push({ id: f.folder_id, name: f.folder_name, depth });
    if (f.sub_folders && f.sub_folders.length > 0) {
      out.push(...flattenFolders(f.sub_folders, depth + 1));
    }
  }
  return out;
}

export function validateIssueInput(input: { summary: string; tags?: string }): string | null {
  if (input.summary.trim().length < 5) {
    return 'Summary must be at least 5 characters.';
  }
  const tags = parseTags(input.tags);
  if (tags.length > 5) {
    return 'Maximum 5 tags allowed.';
  }
  return null;
}
