'use client';

import { RefreshCw, Search, UserCheck, X } from 'lucide-react';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  isIssueAssignedToUser,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
} from '@/lib/bugasura-utils';
import type { BugasuraIssue, BugasuraSprint, BugasuraUser, IssueFilters } from '@/lib/types';

interface BoardToolbarProps {
  filters: IssueFilters;
  onChange: (next: IssueFilters) => void;
  sprints: BugasuraSprint[];
  members: BugasuraUser[];
  allIssues: BugasuraIssue[];
  currentUser: BugasuraUser | null;
  totalCount: number;
  visibleCount: number;
  loading: boolean;
  onRefresh: () => void;
}

export function BoardToolbar({
  filters,
  onChange,
  sprints,
  members,
  allIssues,
  currentUser,
  totalCount,
  visibleCount,
  loading,
  onRefresh,
}: BoardToolbarProps) {
  const hasFilters =
    Boolean(filters.search.trim()) ||
    filters.sprintId !== 'all' ||
    filters.severity !== 'all' ||
    filters.issueType !== 'all' ||
    filters.assigneeId !== 'all';

  const myIssueCount = allIssues.filter((issue) =>
    isIssueAssignedToUser(issue, currentUser)
  ).length;
  const unassignedCount = allIssues.filter(
    (issue) => (issue.assignees || []).length === 0
  ).length;

  const isOnlyMine = filters.assigneeId === 'me';

  const assigneeSelectValue =
    filters.assigneeId === 'all'
      ? 'all'
      : filters.assigneeId === 'me'
        ? 'me'
        : filters.assigneeId === 'unassigned'
          ? 'unassigned'
          : String(filters.assigneeId);

  return (
    <div className="shrink-0 border-b border-[#EBECF0] bg-white px-4 lg:px-5 py-2.5">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {/* Mobile search input */}
          <div className="relative md:hidden w-full">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#626F86]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              placeholder="Search issues..."
              aria-label="Filter issues by text"
              className="w-full rounded-md border border-[#DFE1E6] bg-[#F7F8F9] py-1.5 pl-8 pr-2.5 text-xs text-[#172B4D] placeholder:text-[#626F86] focus:border-[#0C66E4] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
            <select
              aria-label="Filter by sprint"
              value={filters.sprintId === 'all' ? 'all' : String(filters.sprintId)}
              onChange={(e) =>
                onChange({
                  ...filters,
                  sprintId: e.target.value === 'all' ? 'all' : Number(e.target.value),
                })
              }
              className="min-w-0 rounded-md border border-[#DFE1E6] bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#172B4D] hover:bg-[#F7F8F9] focus:border-[#0C66E4] focus:outline-none"
            >
              <option value="all">All sprints</option>
              {sprints.map((sprint) => (
                <option key={sprint.sprint_id} value={sprint.sprint_id}>
                  {sprint.sprint_name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by assignee"
              value={assigneeSelectValue}
              onChange={(e) => {
                const val = e.target.value;
                onChange({
                  ...filters,
                  assigneeId:
                    val === 'all'
                      ? 'all'
                      : val === 'me'
                        ? 'me'
                        : val === 'unassigned'
                          ? 'unassigned'
                          : Number(val),
                });
              }}
              className="min-w-0 sm:max-w-[200px] rounded-md border border-[#DFE1E6] bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#172B4D] hover:bg-[#F7F8F9] focus:border-[#0C66E4] focus:outline-none"
            >
              <option value="all">All assignees ({members.length})</option>
              <option value="me">Assigned to me ({myIssueCount})</option>
              <option value="unassigned">Unassigned ({unassignedCount})</option>
              {members.map((member) => {
                const count = allIssues.filter((issue) =>
                  (issue.assignees || []).some(
                    (a) => Number(a.user_id) === Number(member.user_id)
                  )
                ).length;
                return (
                  <option key={member.user_id} value={String(member.user_id)}>
                    {member.name || member.email_id} ({count})
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Filter by severity"
              value={filters.severity}
              onChange={(e) => onChange({ ...filters, severity: e.target.value })}
              className="min-w-0 rounded-md border border-[#DFE1E6] bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#172B4D] hover:bg-[#F7F8F9] focus:border-[#0C66E4] focus:outline-none"
            >
              <option value="all">Severity</option>
              {ISSUE_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {formatSeverityLabel(sev)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by issue type"
              value={filters.issueType}
              onChange={(e) => onChange({ ...filters, issueType: e.target.value })}
              className="min-w-0 rounded-md border border-[#DFE1E6] bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#172B4D] hover:bg-[#F7F8F9] focus:border-[#0C66E4] focus:outline-none"
            >
              <option value="all">Type</option>
              {ISSUE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {formatIssueTypeLabel(type)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...filters,
                assigneeId: isOnlyMine ? 'all' : 'me',
              })
            }
            aria-pressed={isOnlyMine}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnlyMine
                ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4]'
                : 'border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F7F8F9] hover:text-[#172B4D]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Assigned to me</span>
            <span className="font-mono text-[11px] tabular-nums">{myIssueCount}</span>
          </button>

          {hasFilters ? (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...filters,
                  search: '',
                  sprintId: 'all',
                  severity: 'all',
                  issueType: 'all',
                  assigneeId: 'all',
                })
              }
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] whitespace-nowrap cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <span className="text-xs text-[#626F86] tabular-nums whitespace-nowrap">
            {visibleCount === totalCount
              ? `${totalCount} ${totalCount === 1 ? 'issue' : 'issues'}`
              : `${visibleCount} of ${totalCount} issues`}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh issues"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>
    </div>
  );
}
