'use client';

import { useMemo, useState } from 'react';
import { RefreshCw, Search, SlidersHorizontal, UserCheck, X } from 'lucide-react';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  isIssueAssignedToUser,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
} from '@/lib/bugasura-utils';
import type { BugasuraIssue, BugasuraSprint, BugasuraUser, IssueFilters } from '@/lib/types';
import { CustomSelect, type CustomSelectOption } from './custom-select';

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
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeDropdownCount = [
    filters.sprintId !== 'all',
    filters.severity !== 'all',
    filters.issueType !== 'all',
    filters.assigneeId !== 'all' && filters.assigneeId !== 'me',
  ].filter(Boolean).length;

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

  const sprintOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'all', label: 'All sprints' },
      ...sprints.map((sprint) => ({
        value: String(sprint.sprint_id),
        label: sprint.sprint_name,
      })),
    ],
    [sprints]
  );

  const assigneeOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'all', label: 'All assignees', meta: String(members.length) },
      { value: 'me', label: 'Assigned to me', meta: String(myIssueCount) },
      { value: 'unassigned', label: 'Unassigned', meta: String(unassignedCount) },
      ...members.map((member) => {
        const count = allIssues.filter((issue) =>
          (issue.assignees || []).some((a) => Number(a.user_id) === Number(member.user_id))
        ).length;
        return {
          value: String(member.user_id),
          label: member.name || member.email_id || `User #${member.user_id}`,
          meta: String(count),
        };
      }),
    ],
    [members, allIssues, myIssueCount, unassignedCount]
  );

  const severityOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'all', label: 'All severities' },
      ...ISSUE_SEVERITIES.map((sev) => ({
        value: sev,
        label: formatSeverityLabel(sev),
      })),
    ],
    []
  );

  const typeOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'all', label: 'All types' },
      ...ISSUE_TYPES.map((type) => ({
        value: type,
        label: formatIssueTypeLabel(type),
      })),
    ],
    []
  );

  const handleAssigneeChange = (val: string) => {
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
  };

  const clearAll = () =>
    onChange({
      ...filters,
      search: '',
      sprintId: 'all',
      severity: 'all',
      issueType: 'all',
      assigneeId: 'all',
    });

  return (
    <div className="shrink-0 border-b border-[#EBECF0] bg-white px-3 sm:px-4 lg:px-5 py-2 sm:py-2.5">
      {/* Mobile compact toolbar (< md) */}
      <div className="md:hidden space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#626F86]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              placeholder="Search issues..."
              aria-label="Filter issues by text"
              className="w-full min-h-[40px] rounded-md border border-[#DFE1E6] bg-[#F7F8F9] py-2 pl-8 pr-2.5 text-sm text-[#172B4D] placeholder:text-[#626F86] focus:border-[#0C66E4] focus:bg-white focus:outline-none"
            />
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
            aria-label="Assigned to me"
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnlyMine
                ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4]'
                : 'border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F7F8F9]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Mine</span>
            <span className="font-mono text-[11px] tabular-nums">{myIssueCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            aria-expanded={mobileFiltersOpen}
            aria-label="Toggle filters"
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mobileFiltersOpen || activeDropdownCount > 0
                ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4]'
                : 'border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F7F8F9]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {activeDropdownCount > 0 ? (
              <span className="font-mono text-[11px] tabular-nums">{activeDropdownCount}</span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh issues"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F1F2F4] disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {mobileFiltersOpen ? (
          <div className="rounded-lg border border-[#E2E5E9] bg-[#F7F8F9] p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <CustomSelect
                ariaLabel="Filter by sprint"
                value={filters.sprintId === 'all' ? 'all' : String(filters.sprintId)}
                options={sprintOptions}
                onChange={(val) =>
                  onChange({
                    ...filters,
                    sprintId: val === 'all' ? 'all' : Number(val),
                  })
                }
                size="sm"
              />

              <CustomSelect
                ariaLabel="Filter by assignee"
                value={assigneeSelectValue}
                options={assigneeOptions}
                onChange={handleAssigneeChange}
                size="sm"
              />

              <CustomSelect
                ariaLabel="Filter by severity"
                value={filters.severity}
                options={severityOptions}
                onChange={(val) => onChange({ ...filters, severity: val })}
                size="sm"
              />

              <CustomSelect
                ariaLabel="Filter by issue type"
                value={filters.issueType}
                options={typeOptions}
                onChange={(val) => onChange({ ...filters, issueType: val })}
                size="sm"
              />
            </div>

            <div className="flex items-center justify-between pt-0.5 text-xs text-[#626F86]">
              <span className="tabular-nums">
                {visibleCount === totalCount
                  ? `${totalCount} ${totalCount === 1 ? 'issue' : 'issues'}`
                  : `${visibleCount} of ${totalCount} issues`}
              </span>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 font-medium text-[#0C66E4] hover:bg-[#E9F2FF] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear filters</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Desktop & tablet full toolbar (md+) */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            ariaLabel="Filter by sprint"
            value={filters.sprintId === 'all' ? 'all' : String(filters.sprintId)}
            options={sprintOptions}
            onChange={(val) =>
              onChange({
                ...filters,
                sprintId: val === 'all' ? 'all' : Number(val),
              })
            }
            size="sm"
            className="w-[175px]"
            menuMinWidth={220}
          />

          <CustomSelect
            ariaLabel="Filter by assignee"
            value={assigneeSelectValue}
            options={assigneeOptions}
            onChange={handleAssigneeChange}
            size="sm"
            className="w-[175px]"
            menuMinWidth={220}
          />

          <CustomSelect
            ariaLabel="Filter by severity"
            value={filters.severity}
            options={severityOptions}
            onChange={(val) => onChange({ ...filters, severity: val })}
            size="sm"
            className="w-[132px]"
            menuMinWidth={160}
          />

          <CustomSelect
            ariaLabel="Filter by issue type"
            value={filters.issueType}
            options={typeOptions}
            onChange={(val) => onChange({ ...filters, issueType: val })}
            size="sm"
            className="w-[136px]"
            menuMinWidth={170}
          />

          <button
            type="button"
            onClick={() =>
              onChange({
                ...filters,
                assigneeId: isOnlyMine ? 'all' : 'me',
              })
            }
            aria-pressed={isOnlyMine}
            className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              onClick={clearAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] whitespace-nowrap cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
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
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>
    </div>
  );
}
