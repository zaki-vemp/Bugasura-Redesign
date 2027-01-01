'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Rocket,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  formatShortDate,
  hasHtmlMarkup,
  isDeletedComment,
  isSystemComment,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
  stripHtmlSafely,
} from '@/lib/bugasura-utils';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraIssue,
  BugasuraSprint,
  BugasuraStatus,
  BugasuraUser,
} from '@/lib/types';
import { AntigravityExportModal } from './antigravity-export-modal';
import { AttachmentGallery } from './attachment-gallery';
import { CustomSelect } from './custom-select';
import { AvatarCircle, InlineErrorBanner, IssueTypeIcon } from './issue-icons';
import { SafeRichText } from './safe-rich-text';

interface IssueDetailModalProps {
  issue: BugasuraIssue;
  statuses: BugasuraStatus[];
  sprints: BugasuraSprint[];
  members: BugasuraUser[];
  comments: BugasuraComment[];
  attachments: BugasuraAttachment[];
  assignees: BugasuraUser[];
  loadingMeta: boolean;
  teamName?: string;
  projectId?: number | null;
  projectName?: string;
  projectPrefix?: string;
  onNotify?: (message: string) => void;
  onClose: () => void;
  onUpdateIssue: (
    issue: BugasuraIssue,
    patch: Partial<BugasuraIssue>
  ) => Promise<string | null>;
  onDeleteIssue: (issueKey: number) => Promise<string | null>;
  onAddAssignee: (issueKey: number, userId: number) => Promise<string | null>;
  onRemoveAssignee: (issueKey: number, userId: number) => Promise<string | null>;
  onAddComment: (issueKey: number, text: string, isPublic: boolean) => Promise<string | null>;
  onUpdateComment: (issueKey: number, commentId: number, text: string) => Promise<string | null>;
  onDeleteComment: (issueKey: number, commentId: number) => Promise<string | null>;
  onDeleteAttachment: (issueKey: number, fileName: string) => Promise<string | null>;
}

export function IssueDetailModal({
  issue,
  statuses,
  sprints,
  members,
  comments,
  attachments,
  assignees,
  loadingMeta,
  teamName,
  projectId,
  projectName,
  projectPrefix,
  onNotify,
  onClose,
  onUpdateIssue,
  onDeleteIssue,
  onAddAssignee,
  onRemoveAssignee,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onDeleteAttachment,
}: IssueDetailModalProps) {
  const [summary, setSummary] = useState(issue.summary);
  const [description, setDescription] = useState(issue.description || '');
  const [editingDesc, setEditingDesc] = useState(false);
  const [tagsDraft, setTagsDraft] = useState(issue.tags || '');
  const [newComment, setNewComment] = useState('');
  const [isPublicComment, setIsPublicComment] = useState(true);
  const [showSystemComments, setShowSystemComments] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<number | null>(null);
  const [confirmDeleteIssue, setConfirmDeleteIssue] = useState(false);
  const [assigneeQuery, setAssigneeQuery] = useState('');
  const [showEnv, setShowEnv] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [savingField, setSavingField] = useState(false);

  const assigneePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exportOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, exportOpen]);

  const handlePatch = async (patch: Partial<BugasuraIssue>) => {
    setSavingField(true);
    setLocalError(null);
    const err = await onUpdateIssue(issue, patch);
    setSavingField(false);
    if (err) setLocalError(err);
  };

  const handleSaveSummary = async () => {
    if (summary.trim() === issue.summary.trim()) return;
    if (summary.trim().length < 5) {
      setLocalError('Summary must be at least 5 characters.');
      setSummary(issue.summary);
      return;
    }
    await handlePatch({ summary: summary.trim() });
  };

  const startEditingDesc = () => {
    setDescription((prev) => (hasHtmlMarkup(prev) ? stripHtmlSafely(prev) : prev));
    setEditingDesc(true);
  };

  const handleSaveDesc = async () => {
    await handlePatch({ description });
    setEditingDesc(false);
  };

  const handleSaveTags = async () => {
    if (tagsDraft.trim() === (issue.tags || '').trim()) return;
    await handlePatch({ tags: tagsDraft.trim() });
  };

  const handlePostComment = async () => {
    if (!newComment.trim()) return;
    setSavingField(true);
    setLocalError(null);
    const err = await onAddComment(issue.issue_key, newComment.trim(), isPublicComment);
    setSavingField(false);
    if (err) {
      setLocalError(err);
    } else {
      setNewComment('');
    }
  };

  const handleSaveCommentEdit = async (commentId: number) => {
    if (!editingCommentText.trim()) return;
    setSavingField(true);
    const err = await onUpdateComment(issue.issue_key, commentId, editingCommentText.trim());
    setSavingField(false);
    if (err) {
      setLocalError(err);
    } else {
      setEditingCommentId(null);
      setEditingCommentText('');
    }
  };

  const handleConfirmDeleteComment = async (commentId: number) => {
    const err = await onDeleteComment(issue.issue_key, commentId);
    if (err) setLocalError(err);
    setConfirmDeleteCommentId(null);
  };

  const handleConfirmDeleteIssue = async () => {
    const err = await onDeleteIssue(issue.issue_key);
    if (err) {
      setLocalError(err);
    } else {
      onClose();
    }
  };

  const statusColorMap = new Map(statuses.map((s) => [s.name.toLowerCase(), s.color]));
  const statusNames = statuses.map((s) => s.name);
  const statusOptions = (statusNames.includes(issue.status)
    ? statusNames
    : [issue.status, ...statusNames]
  ).map((name) => ({
    value: name,
    label: name,
    color: statusColorMap.get(name.toLowerCase()) || '#626F86',
  }));

  const severityOptions = ISSUE_SEVERITIES.map((s) => ({
    value: s,
    label: formatSeverityLabel(s),
  }));

  const typeOptions = ISSUE_TYPES.map((t) => ({
    value: t,
    label: formatIssueTypeLabel(t),
  }));

  const sprintOptions = sprints.map((s) => ({
    value: String(s.sprint_id),
    label: s.sprint_name,
  }));

  const visibleComments = showSystemComments
    ? comments
    : comments.filter((c) => !isSystemComment(c));

  const assignedIds = new Set(assignees.map((a) => Number(a.user_id)));

  const envRows = [
    ['Device', issue.device_name],
    ['OS', [issue.os_name, issue.os_version].filter(Boolean).join(' ')],
    ['Browser', [issue.browser_name, issue.browser_version].filter(Boolean).join(' ')],
    ['Resolution', issue.resolution],
    ['Network', issue.network_name],
    ['Platform', [issue.platform_type, issue.platform].filter(Boolean).join(' · ')],
  ].filter(([, val]) => Boolean(val));

  const focusAssigneePicker = () => {
    assigneePickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091E42]/45 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Issue ${issue.issue_id}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[100dvh] sm:h-full sm:max-h-[88vh] w-full max-w-[1000px] flex-col rounded-none sm:rounded-lg border-0 sm:border border-[#E2E5E9] bg-white shadow-2xl overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[#EBECF0] px-4 sm:px-5 py-2.5 sm:py-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[#44546F] min-w-0">
            <IssueTypeIcon type={issue.issue_type} showLabel />
            <span aria-hidden="true" className="text-[#8590A2]">
              /
            </span>
            <span className="font-mono font-semibold text-[#172B4D] tabular-nums">
              {issue.issue_id || `#${issue.issue_key}`}
            </span>
            {savingField ? (
              <span className="ml-2 text-[#626F86]">Saving...</span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-md border border-[#CCE0FF] bg-[#E9F2FF] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#0C66E4] transition-colors hover:bg-[#CCE0FF] whitespace-nowrap cursor-pointer"
            >
              <Rocket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Antigravity</span>
              <span className="hidden sm:inline">Export to Antigravity</span>
            </button>

            {confirmDeleteIssue ? (
              <div className="flex items-center gap-1.5 mr-1">
                <span className="hidden xs:inline text-xs font-medium text-[#AE2A19]">Delete issue?</span>
                <button
                  type="button"
                  onClick={handleConfirmDeleteIssue}
                  className="min-h-[36px] rounded bg-[#DE350B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#BF2600] cursor-pointer"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteIssue(false)}
                  className="min-h-[36px] rounded px-2 py-1 text-xs text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteIssue(true)}
                aria-label="Delete issue"
                className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md p-2 text-[#626F86] hover:bg-[#FFECEB] hover:text-[#AE2A19] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close issue detail"
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md p-2 text-[#626F86] hover:bg-[#F1F2F4] hover:text-[#172B4D] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body: single smooth scroll on mobile, 2-column split scroll on lg+ */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden pb-safe">
          {/* Left main pane */}
          <div className="board-scroll lg:col-span-8 lg:overflow-y-auto p-4 sm:p-6 space-y-5">
            {localError ? (
              <InlineErrorBanner message={localError} onDismiss={() => setLocalError(null)} />
            ) : null}

            {/* Editable Summary */}
            <div>
              <label htmlFor="detail-summary" className="sr-only">
                Issue summary
              </label>
              <textarea
                id="detail-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                onBlur={handleSaveSummary}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                className="w-full resize-none rounded-md border border-transparent px-2 py-1 -mx-2 text-lg sm:text-xl font-bold leading-snug text-[#172B4D] hover:bg-[#F7F8F9] focus:border-[#0C66E4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
              />
            </div>

            {/* Dedicated "Assigned to" entity */}
            <section
              aria-label="Assigned to"
              className="rounded-lg border border-[#E2E5E9] bg-[#FAFBFC] px-3.5 py-3"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#44546F]">
                  <Users className="h-3.5 w-3.5 text-[#626F86]" aria-hidden="true" />
                  <span>Assigned to</span>
                  <span className="font-mono text-[11px] font-medium text-[#626F86] tabular-nums">
                    ({assignees.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={focusAssigneePicker}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#0C66E4] hover:bg-[#E9F2FF] cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{assignees.length > 0 ? 'Change' : 'Assign'}</span>
                </button>
              </div>

              {loadingMeta && assignees.length === 0 ? (
                <p className="text-xs text-[#626F86]">Loading assignees...</p>
              ) : assignees.length === 0 ? (
                <p className="text-xs text-[#626F86]">
                  Unassigned · Select a team member from the sidebar to assign this task.
                </p>
              ) : (
                <ul className="divide-y divide-[#EBECF0] rounded-md border border-[#EBECF0] bg-white">
                  {assignees.map((person) => (
                    <li
                      key={person.user_id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarCircle name={person.name} email={person.email_id} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-semibold text-[#172B4D]">
                            {person.name || person.email_id || `User #${person.user_id}`}
                          </p>
                          {person.email_id && person.name ? (
                            <p className="truncate text-[11px] text-[#626F86]">{person.email_id}</p>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveAssignee(issue.issue_key, person.user_id)}
                        aria-label={`Unassign ${person.name || person.email_id}`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#626F86] hover:bg-[#FFECEB] hover:text-[#AE2A19] transition-colors cursor-pointer shrink-0"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden xs:inline">Unassign</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Editable Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-xs font-bold text-[#44546F]">Description</h3>
                {!editingDesc ? (
                  <button
                    type="button"
                    onClick={startEditingDesc}
                    className="text-xs font-medium text-[#0C66E4] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                ) : null}
              </div>

              {editingDesc ? (
                <div className="space-y-2">
                  <textarea
                    rows={6}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    aria-label="Issue description"
                    className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm leading-relaxed text-[#172B4D] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveDesc}
                      className="rounded-md bg-[#0C66E4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0055CC] cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDescription(issue.description || '');
                        setEditingDesc(false);
                      }}
                      className="rounded-md px-3 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={startEditingDesc}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      startEditingDesc();
                    }
                  }}
                  aria-label="Edit issue description"
                  className="block w-full rounded-md px-2 py-2 -mx-2 text-left text-sm leading-relaxed text-[#172B4D] hover:bg-[#F7F8F9] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20 cursor-pointer"
                >
                  <SafeRichText
                    content={description}
                    placeholder="Add steps to reproduce or context..."
                  />
                </div>
              )}
            </div>

            {/* Attachments */}
            <AttachmentGallery
              attachments={attachments}
              onDelete={(fileName) => onDeleteAttachment(issue.issue_key, fileName)}
            />

            {/* Comments */}
            <div className="pt-2 border-t border-[#EBECF0]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold text-[#44546F]">
                  Comments ({visibleComments.length})
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#626F86] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSystemComments}
                    onChange={(e) => setShowSystemComments(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#0C66E4]"
                  />
                  <span>Show activity logs</span>
                </label>
              </div>

              {/* Add comment box */}
              <div className="space-y-2 mb-5">
                <textarea
                  rows={2}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a comment..."
                  aria-label="Add a comment"
                  className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#626F86] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublicComment}
                      onChange={(e) => setIsPublicComment(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#0C66E4]"
                    />
                    <span>Public comment</span>
                  </label>
                  <button
                    type="button"
                    disabled={!newComment.trim() || savingField}
                    onClick={handlePostComment}
                    className="rounded-md bg-[#0C66E4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0055CC] disabled:opacity-50 cursor-pointer"
                  >
                    Post comment
                  </button>
                </div>
              </div>

              {loadingMeta && comments.length === 0 ? (
                <p className="text-xs text-[#626F86]">Loading comments...</p>
              ) : visibleComments.length === 0 ? (
                <p className="text-xs text-[#626F86]">No comments yet.</p>
              ) : (
                <ul className="space-y-4">
                  {visibleComments.map((comment) => {
                    const isSys = isSystemComment(comment);
                    const isDel = isDeletedComment(comment);
                    const isEditing = editingCommentId === comment.comment_id;
                    const plain = stripHtmlSafely(comment.comment);

                    return (
                      <li key={comment.comment_id} className="flex items-start gap-2.5">
                        <AvatarCircle name={comment.creator_name || 'User'} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-[#172B4D]">
                              {comment.creator_name || 'Member'}
                            </span>
                            <span className="text-[#626F86] tabular-nums">
                              {formatShortDate(comment.created_date || comment.created_dt)}
                            </span>
                            {comment.is_public_comment === 0 ? (
                              <span className="text-[#974F0C]">· Private</span>
                            ) : null}
                          </div>

                          {isEditing ? (
                            <div className="mt-1.5 space-y-2">
                              <textarea
                                rows={2}
                                value={editingCommentText}
                                onChange={(e) => setEditingCommentText(e.target.value)}
                                aria-label="Edit comment"
                                className="w-full rounded-md border border-[#CFD5DC] px-2.5 py-1.5 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveCommentEdit(comment.comment_id)}
                                  className="rounded bg-[#0C66E4] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCommentId(null)}
                                  className="rounded px-2.5 py-1 text-xs text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p
                              className={`mt-1 text-sm leading-relaxed whitespace-pre-wrap ${
                                isDel || isSys ? 'italic text-[#626F86]' : 'text-[#172B4D]'
                              }`}
                            >
                              {plain}
                            </p>
                          )}

                          {!isSys && !isDel && !isEditing ? (
                            <div className="mt-1.5 flex items-center gap-3 text-xs text-[#626F86]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(comment.comment_id);
                                  setEditingCommentText(plain);
                                }}
                                className="inline-flex items-center gap-1 hover:text-[#172B4D] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              {confirmDeleteCommentId === comment.comment_id ? (
                                <span className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDeleteComment(comment.comment_id)}
                                    className="font-semibold text-[#AE2A19] hover:underline cursor-pointer"
                                  >
                                    Confirm delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCommentId(null)}
                                    className="hover:text-[#172B4D] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCommentId(comment.comment_id)}
                                  className="hover:text-[#AE2A19] cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Right metadata sidebar */}
          <aside className="board-scroll lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#EBECF0] bg-[#FAFBFC] lg:overflow-y-auto p-4 sm:p-5 space-y-4">
            <div>
              <label htmlFor="detail-status" className="block text-[11px] font-bold text-[#626F86] mb-1">
                Status
              </label>
              <CustomSelect
                id="detail-status"
                ariaLabel="Issue status"
                value={issue.status}
                options={statusOptions}
                onChange={(val) => handlePatch({ status: val })}
                size="md"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="detail-severity" className="block text-[11px] font-bold text-[#626F86] mb-1">
                  Severity
                </label>
                <CustomSelect
                  id="detail-severity"
                  ariaLabel="Issue severity"
                  value={(issue.severity || 'MEDIUM').toUpperCase()}
                  options={severityOptions}
                  onChange={(val) => handlePatch({ severity: val })}
                  size="sm"
                />
              </div>
              <div>
                <label htmlFor="detail-type" className="block text-[11px] font-bold text-[#626F86] mb-1">
                  Type
                </label>
                <CustomSelect
                  id="detail-type"
                  ariaLabel="Issue type"
                  value={(issue.issue_type || 'BUG').toUpperCase()}
                  options={typeOptions}
                  onChange={(val) => handlePatch({ issue_type: val })}
                  size="sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="detail-sprint" className="block text-[11px] font-bold text-[#626F86] mb-1">
                Sprint
              </label>
              <CustomSelect
                id="detail-sprint"
                ariaLabel="Issue sprint"
                value={issue.sprint_id ? String(issue.sprint_id) : ''}
                options={sprintOptions}
                onChange={(val) => handlePatch({ sprint_id: Number(val) })}
                placeholder="Select sprint"
                size="sm"
              />
            </div>

            <div>
              <label htmlFor="detail-tags" className="block text-[11px] font-bold text-[#626F86] mb-1">
                Tags
              </label>
              <input
                id="detail-tags"
                type="text"
                value={tagsDraft}
                onChange={(e) => setTagsDraft(e.target.value)}
                onBlur={handleSaveTags}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder="Comma-separated"
                className="w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
              />
            </div>

            {/* Manage assignees picker */}
            <div ref={assigneePickerRef}>
              <p className="text-[11px] font-bold text-[#626F86] mb-1.5">
                Manage assignees ({assignees.length})
              </p>
              {members.length > 6 ? (
                <input
                  type="search"
                  value={assigneeQuery}
                  onChange={(e) => setAssigneeQuery(e.target.value)}
                  placeholder="Find member..."
                  aria-label="Search assignees"
                  className="mb-1.5 w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1 text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
                />
              ) : null}
              {members.length === 0 ? (
                <p className="text-xs text-[#8590A2]">No project members loaded.</p>
              ) : (
                <div className="space-y-1 max-h-52 overflow-y-auto">
                  {[...members]
                    .filter((member) => {
                      const q = assigneeQuery.trim().toLowerCase();
                      if (!q) return true;
                      return `${member.name || ''} ${member.email_id || ''}`
                        .toLowerCase()
                        .includes(q);
                    })
                    .sort((a, b) => {
                      const aOn = assignedIds.has(Number(a.user_id)) ? 0 : 1;
                      const bOn = assignedIds.has(Number(b.user_id)) ? 0 : 1;
                      if (aOn !== bOn) return aOn - bOn;
                      return (a.name || a.email_id || '').localeCompare(
                        b.name || b.email_id || ''
                      );
                    })
                    .map((member) => {
                      const isAssigned = assignedIds.has(Number(member.user_id));
                      return (
                        <button
                          key={member.user_id}
                          type="button"
                          onClick={() =>
                            isAssigned
                              ? onRemoveAssignee(issue.issue_key, member.user_id)
                              : onAddAssignee(issue.issue_key, member.user_id)
                          }
                          aria-pressed={isAssigned}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                            isAssigned
                              ? 'bg-[#E9F2FF] text-[#09326C] font-medium'
                              : 'text-[#44546F] hover:bg-[#EBECF0]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <AvatarCircle name={member.name} email={member.email_id} size="xs" />
                            <span className="truncate">{member.name || member.email_id}</span>
                          </span>
                          {isAssigned ? (
                            <Check className="h-3.5 w-3.5 text-[#0C66E4] shrink-0" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Environment accordion */}
            {envRows.length > 0 ? (
              <div className="border-t border-[#EBECF0] pt-3">
                <button
                  type="button"
                  onClick={() => setShowEnv((v) => !v)}
                  aria-expanded={showEnv}
                  className="flex w-full items-center justify-between text-[11px] font-bold text-[#626F86] cursor-pointer"
                >
                  <span>Environment</span>
                  {showEnv ? (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                {showEnv ? (
                  <dl className="mt-2 space-y-1.5 text-xs">
                    {envRows.map(([label, val]) => (
                      <div key={String(label)} className="flex justify-between gap-2">
                        <dt className="text-[#626F86]">{label}</dt>
                        <dd className="text-right font-medium text-[#172B4D] truncate">{val}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
            ) : null}

            {/* Reporter & timestamps */}
            <div className="border-t border-[#EBECF0] pt-3 space-y-1 text-[11px] text-[#626F86]">
              {issue.creator_name ? (
                <p>
                  Reported by <span className="font-medium text-[#44546F]">{issue.creator_name}</span>
                </p>
              ) : null}
              {issue.created_date ? (
                <p className="tabular-nums">Created {formatShortDate(issue.created_date)}</p>
              ) : null}
              {issue.last_modified_date ? (
                <p className="tabular-nums">Updated {formatShortDate(issue.last_modified_date)}</p>
              ) : null}
            </div>
          </aside>
        </div>
      </div>

      {exportOpen ? (
        <AntigravityExportModal
          issue={issue}
          assignees={assignees}
          comments={comments}
          attachments={attachments}
          teamName={teamName}
          projectId={projectId}
          projectName={projectName}
          projectPrefix={projectPrefix}
          onClose={() => setExportOpen(false)}
          onNotify={onNotify}
        />
      ) : null}
    </div>
  );
}
