'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Folder, MessageSquare, Pencil, Plus, Reply, Trash2, X } from 'lucide-react';
import {
  buildCommentTree,
  flattenFolders,
  formatSeverityLabel,
  formatShortDate,
  isDeletedComment,
  ISSUE_SEVERITIES,
  stripHtmlSafely,
} from '@/lib/bugasura-utils';
import type {
  BugasuraComment,
  BugasuraFolder,
  BugasuraRequirement,
  CommentTreeNode,
} from '@/lib/types';
import { AvatarCircle, InlineErrorBanner } from './issue-icons';

interface RequirementsViewProps {
  requirements: BugasuraRequirement[];
  folders: BugasuraFolder[];
  commentsByReq: Record<number, BugasuraComment[]>;
  loadingCommentsFor: number | null;
  onLoadComments: (requirementId: number) => void;
  onCreateRequirement: (payload: {
    title: string;
    details: string;
    folder_id: number;
    priority: string;
    severity: string;
    tags: string;
  }) => Promise<string | null>;
  onUpdateRequirement: (
    req: BugasuraRequirement,
    patch: Partial<BugasuraRequirement>
  ) => Promise<string | null>;
  onDeleteRequirement: (req: BugasuraRequirement) => Promise<string | null>;
  onAddComment: (
    requirementId: number,
    comment: string,
    parentCommentId?: number | null
  ) => Promise<string | null>;
  onUpdateComment: (
    requirementId: number,
    commentId: number,
    comment: string
  ) => Promise<string | null>;
  onDeleteComment: (requirementId: number, commentId: number) => Promise<string | null>;
}

const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];

export function RequirementsView({
  requirements,
  folders,
  commentsByReq,
  loadingCommentsFor,
  onLoadComments,
  onCreateRequirement,
  onUpdateRequirement,
  onDeleteRequirement,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: RequirementsViewProps) {
  const flatFolders = flattenFolders(folders);
  const [selectedId, setSelectedId] = useState<number | null>(
    requirements[0]?.requirement_id || null
  );
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [newTitle, setNewTitle] = useState('');
  const [newDetails, setNewDetails] = useState('');
  const [newFolderId, setNewFolderId] = useState<number>(flatFolders[0]?.id || 0);
  const [newPriority, setNewPriority] = useState('P2');
  const [newSeverity, setNewSeverity] = useState('MEDIUM');
  const [newTags, setNewTags] = useState('');
  const [creating, setCreating] = useState(false);

  // Selected requirement edit state
  const [editTitle, setEditTitle] = useState(requirements[0]?.title || '');
  const [editDetails, setEditDetails] = useState(requirements[0]?.details || '');
  const [editPriority, setEditPriority] = useState(requirements[0]?.priority || 'P2');
  const [editSeverity, setEditSeverity] = useState(requirements[0]?.severity || 'MEDIUM');
  const [editTags, setEditTags] = useState(requirements[0]?.tags || '');
  const [savingReq, setSavingReq] = useState(false);
  const [confirmDeleteReq, setConfirmDeleteReq] = useState(false);

  // Comment state
  const [newComment, setNewComment] = useState('');
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered =
    folderFilter === 'all'
      ? requirements
      : requirements.filter((r) => String(r.folder_id) === folderFilter);

  const selected =
    requirements.find((r) => Number(r.requirement_id) === Number(selectedId)) ||
    filtered[0] ||
    null;

  const selectRequirement = (req: BugasuraRequirement) => {
    setSelectedId(req.requirement_id);
    setEditTitle(req.title || '');
    setEditDetails(req.details || '');
    setEditPriority(req.priority || 'P2');
    setEditSeverity(req.severity || 'MEDIUM');
    setEditTags(req.tags || '');
    setConfirmDeleteReq(false);
    setReplyingToId(null);
    setEditingCommentId(null);
    setConfirmDeleteCommentId(null);
  };

  useEffect(() => {
    if (selected) {
      onLoadComments(selected.requirement_id);
    }
    // Intentionally keyed on selected requirement ID to avoid redundant refetches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.requirement_id]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const targetFolder = newFolderId || flatFolders[0]?.id || 0;
    if (!targetFolder) {
      setError('Select a folder for this requirement.');
      return;
    }
    setCreating(true);
    setError(null);
    const err = await onCreateRequirement({
      title: newTitle.trim(),
      details: newDetails.trim(),
      folder_id: targetFolder,
      priority: newPriority,
      severity: newSeverity,
      tags: newTags.trim(),
    });
    setCreating(false);
    if (err) {
      setError(err);
    } else {
      setCreateOpen(false);
      setNewTitle('');
      setNewDetails('');
      setNewTags('');
    }
  };

  const handleSaveRequirement = async () => {
    if (!selected || !editTitle.trim()) return;
    setSavingReq(true);
    setError(null);
    const err = await onUpdateRequirement(selected, {
      title: editTitle.trim(),
      details: editDetails,
      priority: editPriority,
      severity: editSeverity,
      tags: editTags.trim(),
    });
    setSavingReq(false);
    if (err) setError(err);
  };

  const handleDeleteReq = async () => {
    if (!selected) return;
    const err = await onDeleteRequirement(selected);
    if (err) {
      setError(err);
    } else {
      setConfirmDeleteReq(false);
      setSelectedId(null);
    }
  };

  const handleAddTopComment = async () => {
    if (!selected || !newComment.trim()) return;
    setError(null);
    const err = await onAddComment(selected.requirement_id, newComment.trim(), null);
    if (err) setError(err);
    else setNewComment('');
  };

  const handleAddReply = async (parentId: number) => {
    if (!selected || !replyText.trim()) return;
    setError(null);
    const err = await onAddComment(selected.requirement_id, replyText.trim(), parentId);
    if (err) setError(err);
    else {
      setReplyText('');
      setReplyingToId(null);
    }
  };

  const handleSaveEditComment = async (commentId: number) => {
    if (!selected || !editingCommentText.trim()) return;
    setError(null);
    const err = await onUpdateComment(
      selected.requirement_id,
      commentId,
      editingCommentText.trim()
    );
    if (err) setError(err);
    else {
      setEditingCommentId(null);
      setEditingCommentText('');
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!selected) return;
    setError(null);
    const err = await onDeleteComment(selected.requirement_id, commentId);
    if (err) setError(err);
    setConfirmDeleteCommentId(null);
  };

  const rawComments = selected ? commentsByReq[selected.requirement_id] || [] : [];
  const commentTree = buildCommentTree(rawComments);

  const renderCommentNode = (node: CommentTreeNode, depth = 0) => {
    const deleted = isDeletedComment(node);
    const isEditing = editingCommentId === node.comment_id;
    const isReplying = replyingToId === node.comment_id;
    const plain = stripHtmlSafely(node.comment);

    return (
      <li
        key={node.comment_id}
        className={depth > 0 ? 'ml-8 mt-3 border-l border-[#EBECF0] pl-4' : 'mt-4'}
      >
        <div className="flex items-start gap-2.5">
          <AvatarCircle name={node.creator_name || 'Member'} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#172B4D]">
                {node.creator_name || 'Team Member'}
              </span>
              <span className="text-[#626F86] tabular-nums">
                {formatShortDate(node.created_dt || node.created_date)}
              </span>
            </div>

            {isEditing ? (
              <div className="mt-1.5 space-y-2">
                <textarea
                  rows={2}
                  value={editingCommentText}
                  onChange={(e) => setEditingCommentText(e.target.value)}
                  aria-label="Edit requirement comment"
                  className="w-full rounded-md border border-[#CFD5DC] px-2.5 py-1.5 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveEditComment(node.comment_id)}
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
                  deleted ? 'italic text-[#626F86]' : 'text-[#172B4D]'
                }`}
              >
                {plain}
              </p>
            )}

            {!deleted && !isEditing ? (
              <div className="mt-1.5 flex items-center gap-3 text-xs text-[#626F86]">
                {depth === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingToId(isReplying ? null : node.comment_id);
                      setReplyText('');
                    }}
                    className="inline-flex items-center gap-1 hover:text-[#172B4D] cursor-pointer"
                  >
                    <Reply className="h-3 w-3" aria-hidden="true" />
                    <span>Reply</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setEditingCommentId(node.comment_id);
                    setEditingCommentText(plain);
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#172B4D] cursor-pointer"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                {confirmDeleteCommentId === node.comment_id ? (
                  <span className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(node.comment_id)}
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
                    onClick={() => setConfirmDeleteCommentId(node.comment_id)}
                    className="inline-flex items-center gap-1 hover:text-[#AE2A19] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            ) : null}

            {isReplying ? (
              <div className="mt-2.5 space-y-2">
                <textarea
                  rows={2}
                  autoFocus
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply..."
                  aria-label="Reply to requirement comment"
                  className="w-full rounded-md border border-[#CFD5DC] px-2.5 py-1.5 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddReply(node.comment_id)}
                    className="rounded bg-[#0C66E4] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                  >
                    Post reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyingToId(null)}
                    className="rounded px-2.5 py-1 text-xs text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {node.replies.length > 0 ? (
          <ul>{node.replies.map((reply) => renderCommentNode(reply, depth + 1))}</ul>
        ) : null}
      </li>
    );
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden bg-white">
      {/* Left requirement list pane */}
      <aside className="flex w-full md:w-[320px] shrink-0 flex-col border-b md:border-b-0 md:border-r border-[#E2E5E9] bg-[#FAFBFC] max-h-[42vh] md:max-h-none">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EBECF0]">
          <h1 className="text-sm font-bold text-[#172B4D]">Requirements</h1>
          <button
            type="button"
            onClick={() => {
              setNewFolderId(flatFolders[0]?.id || 0);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-[#0C66E4] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0055CC] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        {flatFolders.length > 0 ? (
          <div className="px-3 py-2 border-b border-[#EBECF0]">
            <label htmlFor="req-folder-filter" className="sr-only">
              Filter by folder
            </label>
            <div className="flex items-center gap-1.5">
              <Folder className="h-3.5 w-3.5 text-[#626F86] shrink-0" aria-hidden="true" />
              <select
                id="req-folder-filter"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="w-full rounded border border-[#DFE1E6] bg-white px-2 py-1 text-xs text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
              >
                <option value="all">All folders</option>
                {flatFolders.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    {`${'— '.repeat(f.depth)}${f.name}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        <div className="board-scroll flex-1 overflow-y-auto divide-y divide-[#EBECF0]">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#626F86]">
              No requirements in this folder yet.
            </div>
          ) : (
            filtered.map((req) => {
              const active = selected?.requirement_id === req.requirement_id;
              return (
                <button
                  key={req.requirement_id}
                  type="button"
                  onClick={() => selectRequirement(req)}
                  className={`block w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#E9F2FF]' : 'hover:bg-[#F1F2F4]'
                  }`}
                >
                  <p
                    className={`text-sm font-semibold leading-snug line-clamp-2 ${
                      active ? 'text-[#09326C]' : 'text-[#172B4D]'
                    }`}
                  >
                    {req.title}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#626F86] tabular-nums">
                    <span className="font-mono">REQ-{req.requirement_id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{req.priority || 'P2'}</span>
                    {req.severity ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatSeverityLabel(req.severity)}</span>
                      </>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right detail & threaded comments pane */}
      <div className="board-scroll flex-1 overflow-y-auto p-5 lg:p-8 bg-white">
        {error ? (
          <div className="mb-4 max-w-3xl">
            <InlineErrorBanner message={error} onDismiss={() => setError(null)} />
          </div>
        ) : null}

        {!selected ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <h2 className="text-base font-semibold text-[#172B4D]">Select a requirement</h2>
            <p className="mt-1 text-sm text-[#626F86]">
              Choose a requirement on the left or create a new spec to start reviewing comments.
            </p>
          </div>
        ) : (
          <div className="max-w-3xl space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#EBECF0] pb-4">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#626F86] tabular-nums">
                  <span className="font-mono font-medium">REQ-{selected.requirement_id}</span>
                  {selected.creator_name ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Created by {selected.creator_name}</span>
                    </>
                  ) : null}
                  {selected.last_modified ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Updated {formatShortDate(selected.last_modified)}</span>
                    </>
                  ) : null}
                </div>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  aria-label="Requirement title"
                  className="w-full rounded-md border border-transparent -mx-2 px-2 py-1 text-xl font-bold text-[#172B4D] hover:bg-[#F7F8F9] focus:border-[#0C66E4] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {confirmDeleteReq ? (
                  <>
                    <button
                      type="button"
                      onClick={handleDeleteReq}
                      className="rounded-md bg-[#DE350B] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteReq(false)}
                      className="rounded-md px-2.5 py-1.5 text-xs text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteReq(true)}
                    aria-label="Delete requirement"
                    className="rounded-md p-2 text-[#626F86] hover:bg-[#FFECEB] hover:text-[#AE2A19] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="req-priority" className="block text-[11px] font-bold text-[#626F86] mb-1">
                  Priority
                </label>
                <select
                  id="req-priority"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value)}
                  className="w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172B4D]"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="req-severity" className="block text-[11px] font-bold text-[#626F86] mb-1">
                  Severity
                </label>
                <select
                  id="req-severity"
                  value={editSeverity}
                  onChange={(e) => setEditSeverity(e.target.value)}
                  className="w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172B4D]"
                >
                  {ISSUE_SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {formatSeverityLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="req-tags" className="block text-[11px] font-bold text-[#626F86] mb-1">
                  Tags
                </label>
                <input
                  id="req-tags"
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="Comma-separated"
                  className="w-full rounded-md border border-[#DFE1E6] px-2.5 py-1.5 text-xs text-[#172B4D]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="req-details" className="block text-xs font-bold text-[#44546F] mb-1.5">
                Specification details
              </label>
              <textarea
                id="req-details"
                rows={5}
                value={editDetails}
                onChange={(e) => setEditDetails(e.target.value)}
                placeholder="Describe acceptance criteria, edge cases, and expected behavior..."
                className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm leading-relaxed text-[#172B4D] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  disabled={savingReq}
                  onClick={handleSaveRequirement}
                  className="rounded-md bg-[#0C66E4] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0055CC] disabled:opacity-50 cursor-pointer"
                >
                  {savingReq ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </div>

            {/* Threaded Requirement Comments */}
            <section className="pt-5 border-t border-[#EBECF0]" aria-label="Requirement comments">
              <div className="flex items-center gap-2 mb-3">
                <MessageSquare className="h-4 w-4 text-[#44546F]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#172B4D]">
                  Comments ({rawComments.length})
                </h2>
              </div>

              <div className="space-y-2 mb-4">
                <textarea
                  rows={2}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment on this requirement..."
                  aria-label="Add requirement comment"
                  className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!newComment.trim()}
                    onClick={handleAddTopComment}
                    className="rounded-md bg-[#0C66E4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0055CC] disabled:opacity-50 cursor-pointer"
                  >
                    Post comment
                  </button>
                </div>
              </div>

              {loadingCommentsFor === selected.requirement_id && rawComments.length === 0 ? (
                <p className="text-xs text-[#626F86]">Loading comments...</p>
              ) : commentTree.length === 0 ? (
                <p className="text-xs text-[#626F86]">No comments on this requirement yet.</p>
              ) : (
                <ul>{commentTree.map((node) => renderCommentNode(node, 0))}</ul>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Create Requirement modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091E42]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-req-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E5E9] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EBECF0] px-5 py-4">
              <h2 id="create-req-title" className="text-base font-bold text-[#172B4D]">
                New requirement
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="rounded p-1 text-[#626F86] hover:bg-[#F1F2F4] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4">
              <div>
                <label htmlFor="new-req-title" className="block text-xs font-semibold text-[#44546F] mb-1">
                  Title
                </label>
                <input
                  id="new-req-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Support SSO sign-in for enterprise teams"
                  className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="new-req-details" className="block text-xs font-semibold text-[#44546F] mb-1">
                  Details
                </label>
                <textarea
                  id="new-req-details"
                  rows={4}
                  value={newDetails}
                  onChange={(e) => setNewDetails(e.target.value)}
                  placeholder="Acceptance criteria, links, or notes..."
                  className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="new-req-folder" className="block text-xs font-semibold text-[#44546F] mb-1">
                    Folder
                  </label>
                  <select
                    id="new-req-folder"
                    value={newFolderId}
                    onChange={(e) => setNewFolderId(Number(e.target.value))}
                    className="w-full rounded-md border border-[#CFD5DC] bg-white px-2.5 py-2 text-xs text-[#172B4D]"
                  >
                    {flatFolders.length === 0 ? (
                      <option value={0}>No folder available</option>
                    ) : (
                      flatFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-req-priority" className="block text-xs font-semibold text-[#44546F] mb-1">
                    Priority
                  </label>
                  <select
                    id="new-req-priority"
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="w-full rounded-md border border-[#CFD5DC] bg-white px-2.5 py-2 text-xs text-[#172B4D]"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-req-severity" className="block text-xs font-semibold text-[#44546F] mb-1">
                    Severity
                  </label>
                  <select
                    id="new-req-severity"
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value)}
                    className="w-full rounded-md border border-[#CFD5DC] bg-white px-2.5 py-2 text-xs text-[#172B4D]"
                  >
                    {ISSUE_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {formatSeverityLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="new-req-tags" className="block text-xs font-semibold text-[#44546F] mb-1">
                  Tags
                </label>
                <input
                  id="new-req-tags"
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="Optional comma-separated tags"
                  className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md px-3.5 py-2 text-sm font-medium text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-md bg-[#0C66E4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0055CC] disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create requirement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
