'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
  validateIssueInput,
} from '@/lib/bugasura-utils';
import type { BugasuraSprint, BugasuraStatus, BugasuraUser } from '@/lib/types';
import { CustomSelect } from './custom-select';
import { AvatarCircle, InlineErrorBanner } from './issue-icons';

interface CreateIssueModalProps {
  statuses: BugasuraStatus[];
  sprints: BugasuraSprint[];
  members: BugasuraUser[];
  currentUser?: BugasuraUser | null;
  defaultStatus?: string;
  defaultSprintId?: number;
  onClose: () => void;
  onSubmit: (payload: {
    summary: string;
    description: string;
    status: string;
    severity: string;
    issue_type: string;
    sprint_id: number;
    tags: string;
    assignee_ids?: number[];
    browser_name?: string;
    os_name?: string;
    device_name?: string;
  }) => Promise<string | null>;
}

export function CreateIssueModal({
  statuses,
  sprints,
  members,
  currentUser,
  defaultStatus,
  defaultSprintId,
  onClose,
  onSubmit,
}: CreateIssueModalProps) {
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(defaultStatus || statuses[0]?.name || 'New');
  const [severity, setSeverity] = useState('MEDIUM');
  const [issueType, setIssueType] = useState('BUG');
  const [sprintId, setSprintId] = useState<number>(
    defaultSprintId ||
      sprints.find((s) => s.sprint_status === 'IN PROGRESS')?.sprint_id ||
      sprints[0]?.sprint_id ||
      0
  );
  const [tags, setTags] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<number[]>([]);
  const [assigneeQuery, setAssigneeQuery] = useState('');
  const [browserName, setBrowserName] = useState('');
  const [osName, setOsName] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selfMember = useMemo(() => {
    if (!currentUser) return null;
    const email = (currentUser.email_id || '').trim().toLowerCase();
    return (
      members.find((m) => Number(m.user_id) === Number(currentUser.user_id)) ||
      (email
        ? members.find((m) => (m.email_id || '').trim().toLowerCase() === email)
        : null) ||
      null
    );
  }, [currentUser, members]);

  const toggleAssignee = (userId: number) => {
    const id = Number(userId);
    setAssigneeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedSet = useMemo(() => new Set(assigneeIds), [assigneeIds]);

  const filteredMembers = useMemo(() => {
    const q = assigneeQuery.trim().toLowerCase();
    return [...members]
      .filter((member) => {
        if (!q) return true;
        return `${member.name || ''} ${member.email_id || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aOn = selectedSet.has(Number(a.user_id)) ? 0 : 1;
        const bOn = selectedSet.has(Number(b.user_id)) ? 0 : 1;
        if (aOn !== bOn) return aOn - bOn;
        return (a.name || a.email_id || '').localeCompare(b.name || b.email_id || '');
      });
  }, [members, assigneeQuery, selectedSet]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sprintId) {
      setError('Create or select a sprint before adding an issue.');
      return;
    }
    const validationErr = validateIssueInput({
      summary,
      tags,
      severity,
      issueType,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    const err = await onSubmit({
      summary: summary.trim(),
      description: description.trim(),
      status,
      severity,
      issue_type: issueType,
      sprint_id: sprintId,
      tags: tags.trim(),
      assignee_ids: assigneeIds,
      browser_name: browserName.trim() || undefined,
      os_name: osName.trim() || undefined,
      device_name: deviceName.trim() || undefined,
    });
    setSaving(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#091E42]/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-issue-title"
    >
      <div className="flex h-[100dvh] sm:h-auto sm:max-h-[90vh] w-full max-w-xl flex-col rounded-none sm:rounded-lg border-0 sm:border border-[#E2E5E9] bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EBECF0] px-4 sm:px-5 py-3 sm:py-4 shrink-0">
          <h2 id="create-issue-title" className="text-base font-bold text-[#172B4D]">
            Create issue
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create issue dialog"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md p-2 text-[#626F86] hover:bg-[#F1F2F4] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="board-scroll flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-safe">
          {error ? <InlineErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          <div>
            <label htmlFor="new-issue-summary" className="block text-xs font-semibold text-[#44546F] mb-1">
              Summary
            </label>
            <input
              id="new-issue-summary"
              type="text"
              autoFocus
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Short, clear title for the bug or task"
              className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
            />
          </div>

          <div>
            <label htmlFor="new-issue-desc" className="block text-xs font-semibold text-[#44546F] mb-1">
              Description
            </label>
            <textarea
              id="new-issue-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Steps to reproduce, expected vs. actual result..."
              className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="new-issue-type" className="block text-xs font-semibold text-[#44546F] mb-1">
                Issue type
              </label>
              <CustomSelect
                id="new-issue-type"
                ariaLabel="Issue type"
                value={issueType}
                options={ISSUE_TYPES.map((t) => ({
                  value: t,
                  label: formatIssueTypeLabel(t),
                }))}
                onChange={setIssueType}
                size="md"
              />
            </div>

            <div>
              <label htmlFor="new-issue-severity" className="block text-xs font-semibold text-[#44546F] mb-1">
                Severity
              </label>
              <CustomSelect
                id="new-issue-severity"
                ariaLabel="Severity"
                value={severity}
                options={ISSUE_SEVERITIES.map((s) => ({
                  value: s,
                  label: formatSeverityLabel(s),
                }))}
                onChange={setSeverity}
                size="md"
              />
            </div>

            <div>
              <label htmlFor="new-issue-status" className="block text-xs font-semibold text-[#44546F] mb-1">
                Status
              </label>
              <CustomSelect
                id="new-issue-status"
                ariaLabel="Status"
                value={status}
                options={statuses.map((s) => ({
                  value: s.name,
                  label: s.name,
                  color: s.color,
                }))}
                onChange={setStatus}
                size="md"
              />
            </div>

            <div>
              <label htmlFor="new-issue-sprint" className="block text-xs font-semibold text-[#44546F] mb-1">
                Sprint
              </label>
              <CustomSelect
                id="new-issue-sprint"
                ariaLabel="Sprint"
                value={sprintId ? String(sprintId) : ''}
                options={
                  sprints.length === 0
                    ? [{ value: '', label: 'No sprints available', disabled: true }]
                    : sprints.map((s) => ({
                        value: String(s.sprint_id),
                        label: s.sprint_name,
                      }))
                }
                onChange={(val) => setSprintId(Number(val))}
                placeholder="Select sprint"
                size="md"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-[#44546F]">
                Assigned to ({assigneeIds.length})
              </span>
              <div className="flex items-center gap-2.5 text-xs">
                {selfMember && !selectedSet.has(Number(selfMember.user_id)) ? (
                  <button
                    type="button"
                    onClick={() => toggleAssignee(selfMember.user_id)}
                    className="font-medium text-[#0C66E4] hover:underline cursor-pointer"
                  >
                    Assign to me
                  </button>
                ) : null}
                {assigneeIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setAssigneeIds([])}
                    className="font-medium text-[#626F86] hover:text-[#172B4D] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>

            {assigneeIds.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-1.5 rounded-md border border-[#CCE0FF] bg-[#E9F2FF]/60 p-2">
                {members
                  .filter((m) => selectedSet.has(Number(m.user_id)))
                  .map((person) => (
                    <span
                      key={person.user_id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#CCE0FF] bg-white px-2 py-1 text-xs font-medium text-[#09326C]"
                    >
                      <AvatarCircle name={person.name} email={person.email_id} size="xs" />
                      <span className="max-w-[140px] truncate">{person.name || person.email_id}</span>
                      <button
                        type="button"
                        onClick={() => toggleAssignee(person.user_id)}
                        aria-label={`Remove ${person.name || person.email_id}`}
                        className="rounded p-0.5 text-[#626F86] hover:bg-[#FFECEB] hover:text-[#AE2A19] cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
              </div>
            ) : null}

            {members.length === 0 ? (
              <p className="rounded-md border border-[#EBECF0] bg-[#FAFBFC] px-3 py-2 text-xs text-[#626F86]">
                No project members loaded. You can assign members after creating the issue.
              </p>
            ) : (
              <div className="rounded-md border border-[#CFD5DC] bg-[#FAFBFC] p-2">
                {members.length > 6 ? (
                  <input
                    type="search"
                    value={assigneeQuery}
                    onChange={(e) => setAssigneeQuery(e.target.value)}
                    placeholder="Find member..."
                    aria-label="Search assignees"
                    className="mb-2 w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
                  />
                ) : null}
                <div
                  role="group"
                  aria-label="Select assignees"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-40 overflow-y-auto"
                >
                  {filteredMembers.length === 0 ? (
                    <p className="col-span-full px-2 py-1.5 text-xs text-[#626F86]">
                      No matching members found.
                    </p>
                  ) : (
                    filteredMembers.map((member) => {
                      const isSelected = selectedSet.has(Number(member.user_id));
                      return (
                        <button
                          key={member.user_id}
                          type="button"
                          onClick={() => toggleAssignee(member.user_id)}
                          aria-pressed={isSelected}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#E9F2FF] text-[#09326C] font-medium'
                              : 'text-[#44546F] hover:bg-[#EBECF0]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <AvatarCircle name={member.name} email={member.email_id} size="xs" />
                            <span className="truncate">{member.name || member.email_id}</span>
                          </span>
                          {isSelected ? (
                            <Check className="h-3.5 w-3.5 text-[#0C66E4] shrink-0" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="new-issue-tags" className="block text-xs font-semibold text-[#44546F] mb-1">
              Tags (comma-separated, up to 5)
            </label>
            <input
              id="new-issue-tags"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g. Checkout, UI, Safari"
              className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
            />
          </div>

          <details className="rounded-md border border-[#EBECF0] px-3.5 py-2.5">
            <summary className="text-xs font-semibold text-[#44546F] cursor-pointer">
              Environment details (optional)
            </summary>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                aria-label="Device name"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="Device (e.g. MacBook Pro)"
                className="rounded-md border border-[#CFD5DC] px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
              <input
                type="text"
                aria-label="Operating system"
                value={osName}
                onChange={(e) => setOsName(e.target.value)}
                placeholder="OS (e.g. macOS 15)"
                className="rounded-md border border-[#CFD5DC] px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
              <input
                type="text"
                aria-label="Browser name"
                value={browserName}
                onChange={(e) => setBrowserName(e.target.value)}
                placeholder="Browser (e.g. Chrome)"
                className="rounded-md border border-[#CFD5DC] px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
            </div>
          </details>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EBECF0]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 rounded-md px-4 py-2 text-sm font-medium text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] sm:min-h-0 rounded-md bg-[#0C66E4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0055CC] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Creating...' : 'Create issue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
