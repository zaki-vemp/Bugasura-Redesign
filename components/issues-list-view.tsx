'use client';

import { useState } from 'react';
import { ArrowUpDown, Trash2 } from 'lucide-react';
import { formatAssigneeSummary, formatShortDate } from '@/lib/bugasura-utils';
import type { BugasuraIssue, BugasuraStatus, IssueFilters } from '@/lib/types';
import { CustomSelect } from './custom-select';
import { AvatarCircle, IssueTypeIcon, SeverityIndicator } from './issue-icons';

interface IssuesListViewProps {
  statuses: BugasuraStatus[];
  issues: BugasuraIssue[];
  loading?: boolean;
  sortBy: IssueFilters['sortBy'];
  onSortChange: (sortBy: IssueFilters['sortBy']) => void;
  onSelectIssue: (issue: BugasuraIssue) => void;
  onPrefetchIssue?: (issueKey: number) => void;
  onMoveIssue: (issue: BugasuraIssue, nextStatus: string) => void;
  onBulkDelete: (issueKeys: number[]) => Promise<void>;
  onCreateIssue: () => void;
}

export function IssuesListView({
  statuses,
  issues,
  loading = false,
  sortBy,
  onSortChange,
  onSelectIssue,
  onPrefetchIssue,
  onMoveIssue,
  onBulkDelete,
  onCreateIssue,
}: IssuesListViewProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const allSelected = issues.length > 0 && selected.length === issues.length;

  const toggleAll = () => {
    setSelected(allSelected ? [] : issues.map((i) => i.issue_key));
    setConfirmingDelete(false);
  };

  const toggleOne = (key: number) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key]
    );
    setConfirmingDelete(false);
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onBulkDelete(selected);
      setSelected([]);
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const statusColorMap = new Map(statuses.map((s) => [s.name.toLowerCase(), s.color]));

  if (loading && issues.length === 0) {
    return (
      <div className="flex-1 p-4 lg:p-6 space-y-2.5 bg-white animate-pulse">
        {[1, 2, 3, 4, 5].map((idx) => (
          <div key={idx} className="h-12 rounded-md bg-[#F1F2F4]" />
        ))}
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center bg-white">
        <h3 className="text-base font-semibold text-[#172B4D]">No matching issues</h3>
        <p className="mt-1 text-sm text-[#626F86] max-w-sm">
          Adjust your filters or create a new issue to start tracking work in this project.
        </p>
        <button
          type="button"
          onClick={onCreateIssue}
          className="mt-4 min-h-[44px] rounded-md bg-[#0C66E4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0055CC] cursor-pointer"
        >
          Create issue
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-white">
      {selected.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5E9] bg-[#E9F2FF] px-3 sm:px-4 lg:px-6 py-2 text-xs text-[#09326C] shrink-0">
          <span className="font-semibold tabular-nums">
            {selected.length} {selected.length === 1 ? 'issue' : 'issues'} selected
          </span>
          <div className="flex items-center gap-2">
            {confirmingDelete ? (
              <>
                <span className="text-[#AE2A19] font-medium">Move to trash?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[36px] rounded-md bg-[#DE350B] px-3 py-1 font-semibold text-white hover:bg-[#BF2600] disabled:opacity-50 cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[36px] rounded-md px-2.5 py-1 font-medium text-[#44546F] hover:bg-white/70 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2.5 py-1 font-semibold text-[#AE2A19] hover:bg-[#FFECEB] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete selected</span>
              </button>
            )}
          </div>
        </div>
      ) : null}

      {/* Mobile touch-first card list (< md) */}
      <div className="md:hidden flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F7F8F9]">
        <div className="flex items-center justify-between gap-2 border-b border-[#EBECF0] bg-white px-3 py-2 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#44546F] cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              aria-label="Select all issues"
              className="h-4 w-4 rounded border-[#CFD5DC] accent-[#0C66E4]"
            />
            <span>Select all ({issues.length})</span>
          </label>
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-[#626F86]" aria-hidden="true" />
            <CustomSelect
              ariaLabel="Sort issues"
              value={sortBy}
              options={[
                { value: 'issue_id', label: 'Sort: Key' },
                { value: 'status', label: 'Sort: Status' },
                { value: 'severity', label: 'Sort: Severity' },
                { value: 'created_date', label: 'Sort: Created' },
              ]}
              onChange={(val) => onSortChange(val as IssueFilters['sortBy'])}
              variant="subtle"
              size="xs"
              className="w-[136px]"
              align="right"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {issues.map((issue) => {
            const checked = selected.includes(issue.issue_key);
            const statusNames = statuses.map((s) => s.name);
            const options = statusNames.includes(issue.status)
              ? statusNames
              : [issue.status, ...statusNames];

            return (
              <article
                key={issue.issue_key}
                className={`rounded-lg border p-3.5 transition-colors ${
                  checked
                    ? 'border-[#0C66E4] bg-[#F0F6FF]'
                    : 'border-[#E2E5E9] bg-white'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOne(issue.issue_key)}
                    aria-label={`Select ${issue.issue_id}`}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CFD5DC] accent-[#0C66E4]"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectIssue(issue)}
                    onFocus={() => onPrefetchIssue?.(issue.issue_key)}
                    className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#626F86] tabular-nums">
                        <IssueTypeIcon type={issue.issue_type} />
                        <span>{issue.issue_id || `#${issue.issue_key}`}</span>
                      </span>
                      <SeverityIndicator severity={issue.severity} />
                    </div>
                    <p className="text-sm font-semibold leading-snug text-[#172B4D] line-clamp-2">
                      {issue.summary}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#626F86] tabular-nums">
                      {issue.sprint_name ? <span>{issue.sprint_name}</span> : null}
                      {issue.sprint_name && issue.created_date ? <span aria-hidden="true">·</span> : null}
                      {issue.created_date ? <span>{formatShortDate(issue.created_date)}</span> : null}
                    </div>
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#F1F2F4] flex items-center justify-between gap-2">
                  {(issue.assignees || []).length > 0 ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="flex items-center -space-x-1 shrink-0">
                        {(issue.assignees || []).slice(0, 2).map((person) => (
                          <AvatarCircle
                            key={person.user_id}
                            name={person.name}
                            email={person.email_id}
                            size="xs"
                          />
                        ))}
                      </div>
                      <span className="truncate text-xs font-medium text-[#44546F]">
                        {formatAssigneeSummary(issue.assignees)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-[#8590A2]">Unassigned</span>
                  )}

                  <CustomSelect
                    ariaLabel={`Change status for ${issue.issue_id}`}
                    value={issue.status}
                    options={options.map((name) => ({
                      value: name,
                      label: name,
                      color: statusColorMap.get(name.toLowerCase()) || '#626F86',
                    }))}
                    onChange={(val) => onMoveIssue(issue, val)}
                    variant="subtle"
                    size="xs"
                    className="w-[144px] shrink-0"
                    align="right"
                  />
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Desktop & tablet data table (md+) */}
      <div className="board-scroll hidden md:block flex-1 overflow-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-[#F7F8F9] border-b border-[#E2E5E9]">
            <tr className="text-xs font-semibold text-[#44546F]">
              <th className="w-10 px-4 py-2.5">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label="Select all issues"
                  className="h-3.5 w-3.5 rounded border-[#CFD5DC] accent-[#0C66E4]"
                />
              </th>
              <th className="w-28 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onSortChange('issue_id')}
                  className={`inline-flex items-center gap-1 cursor-pointer ${
                    sortBy === 'issue_id' ? 'text-[#0C66E4]' : ''
                  }`}
                >
                  <span>Key</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2.5">Summary</th>
              <th className="w-36 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onSortChange('status')}
                  className={`inline-flex items-center gap-1 cursor-pointer ${
                    sortBy === 'status' ? 'text-[#0C66E4]' : ''
                  }`}
                >
                  <span>Status</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="w-28 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onSortChange('severity')}
                  className={`inline-flex items-center gap-1 cursor-pointer ${
                    sortBy === 'severity' ? 'text-[#0C66E4]' : ''
                  }`}
                >
                  <span>Severity</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="w-40 px-3 py-2.5">Sprint</th>
              <th className="w-44 px-3 py-2.5">Assignees</th>
              <th className="w-28 px-4 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('created_date')}
                  className={`inline-flex items-center gap-1 cursor-pointer ${
                    sortBy === 'created_date' ? 'text-[#0C66E4]' : ''
                  }`}
                >
                  <span>Created</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBECF0] text-sm">
            {issues.map((issue) => {
              const checked = selected.includes(issue.issue_key);
              const statusNames = statuses.map((s) => s.name);
              const options = statusNames.includes(issue.status)
                ? statusNames
                : [issue.status, ...statusNames];

              return (
                <tr
                  key={issue.issue_key}
                  onMouseEnter={() => onPrefetchIssue?.(issue.issue_key)}
                  className={`h-11 transition-colors ${
                    checked ? 'bg-[#F0F6FF]' : 'hover:bg-[#F7F8F9]'
                  }`}
                >
                  <td className="px-4 py-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(issue.issue_key)}
                      aria-label={`Select ${issue.issue_id}`}
                      className="h-3.5 w-3.5 rounded border-[#CFD5DC] accent-[#0C66E4]"
                    />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectIssue(issue)}
                      className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#44546F] hover:text-[#0C66E4] tabular-nums cursor-pointer"
                    >
                      <IssueTypeIcon type={issue.issue_type} />
                      <span>{issue.issue_id || `#${issue.issue_key}`}</span>
                    </button>
                  </td>
                  <td className="px-3 py-2 max-w-[360px]">
                    <button
                      type="button"
                      onClick={() => onSelectIssue(issue)}
                      className="block w-full truncate text-left font-medium text-[#172B4D] hover:text-[#0C66E4] cursor-pointer"
                    >
                      {issue.summary}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <CustomSelect
                      ariaLabel={`Change status for ${issue.issue_id}`}
                      value={issue.status}
                      options={options.map((name) => ({
                        value: name,
                        label: name,
                        color: statusColorMap.get(name.toLowerCase()) || '#626F86',
                      }))}
                      onChange={(val) => onMoveIssue(issue, val)}
                      size="xs"
                      className="w-[136px]"
                      menuMinWidth={160}
                    />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <SeverityIndicator severity={issue.severity} />
                  </td>
                  <td className="px-3 py-2 text-xs text-[#626F86] truncate max-w-[160px]">
                    {issue.sprint_name || '—'}
                  </td>
                  <td
                    className="px-3 py-2"
                    title={(issue.assignees || [])
                      .map((p) => p.name || p.email_id)
                      .join(', ')}
                  >
                    {(issue.assignees || []).length > 0 ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex items-center -space-x-1 shrink-0">
                          {(issue.assignees || []).slice(0, 2).map((person) => (
                            <AvatarCircle
                              key={person.user_id}
                              name={person.name}
                              email={person.email_id}
                              size="xs"
                            />
                          ))}
                        </div>
                        <span className="truncate text-xs font-medium text-[#44546F]">
                          {formatAssigneeSummary(issue.assignees)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-[#8590A2]">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-xs text-[#626F86] tabular-nums whitespace-nowrap">
                    {formatShortDate(issue.created_date)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
