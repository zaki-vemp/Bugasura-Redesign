'use client';

import { useState, type DragEvent } from 'react';
import { Plus } from 'lucide-react';
import { formatAssigneeSummary, parseTags } from '@/lib/bugasura-utils';
import type { BugasuraIssue, BugasuraStatus } from '@/lib/types';
import { CustomSelect } from './custom-select';
import { AvatarCircle, IssueTypeIcon, SeverityIndicator } from './issue-icons';

interface KanbanBoardProps {
  statuses: BugasuraStatus[];
  issues: BugasuraIssue[];
  loading: boolean;
  onSelectIssue: (issue: BugasuraIssue) => void;
  onPrefetchIssue?: (issueKey: number) => void;
  onMoveIssue: (issue: BugasuraIssue, nextStatus: string) => void;
  onCreateInStatus: (statusName: string) => void;
}

export function KanbanBoard({
  statuses,
  issues,
  loading,
  onSelectIssue,
  onPrefetchIssue,
  onMoveIssue,
  onCreateInStatus,
}: KanbanBoardProps) {
  const [draggingKey, setDraggingKey] = useState<number | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<string | null>(null);
  const [selectedMobileStatus, setSelectedMobileStatus] = useState<string | null>(null);

  // Include any status values present on issues that aren't in the team's default list
  const statusMap = new Map<string, BugasuraStatus>();
  for (const s of statuses) {
    statusMap.set(s.name.toLowerCase(), s);
  }
  for (const issue of issues) {
    const key = (issue.status || 'New').trim().toLowerCase();
    if (!statusMap.has(key)) {
      statusMap.set(key, {
        name: issue.status || 'New',
        type: 'custom',
        color: '#626F86',
        order: 99,
      });
    }
  }
  const columns = Array.from(statusMap.values());

  const activeMobileCol =
    columns.find(
      (c) =>
        selectedMobileStatus &&
        c.name.trim().toLowerCase() === selectedMobileStatus.trim().toLowerCase()
    ) ||
    columns[0] ||
    null;

  const activeMobileIssues = activeMobileCol
    ? issues.filter(
        (i) =>
          (i.status || 'New').trim().toLowerCase() ===
          activeMobileCol.name.trim().toLowerCase()
      )
    : [];

  const handleDragStart = (e: DragEvent<HTMLButtonElement>, issue: BugasuraIssue) => {
    setDraggingKey(issue.issue_key);
    e.dataTransfer.setData('text/plain', String(issue.issue_key));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e: DragEvent<HTMLElement>, targetStatus: string) => {
    e.preventDefault();
    setDragOverStatus(null);
    const rawKey = e.dataTransfer.getData('text/plain') || String(draggingKey || '');
    setDraggingKey(null);
    const key = Number(rawKey);
    const found = issues.find((i) => Number(i.issue_key) === key);
    if (found && found.status.toLowerCase() !== targetStatus.toLowerCase()) {
      onMoveIssue(found, targetStatus);
    }
  };

  if (loading && issues.length === 0) {
    return (
      <div className="flex flex-1 gap-4 overflow-x-auto p-4 lg:p-6 bg-white">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="w-full md:w-[288px] shrink-0 rounded-lg bg-[#F1F2F4] p-3 space-y-2.5 animate-pulse"
          >
            <div className="h-5 w-28 rounded bg-[#DFE1E6]" />
            <div className="h-24 rounded-md bg-white" />
            <div className="h-20 rounded-md bg-white" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-white" data-testid="kanban-board">
      {/* Mobile touch-first single-column Kanban (< md) */}
      <div className="flex md:hidden flex-1 min-h-0 flex-col overflow-hidden">
        {/* Horizontal status selector bar */}
        <div
          role="tablist"
          aria-label="Workflow status columns"
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-[#EBECF0] bg-[#F7F8F9] px-3 py-2 shrink-0"
        >
          {columns.map((col) => {
            const count = issues.filter(
              (i) => (i.status || 'New').trim().toLowerCase() === col.name.trim().toLowerCase()
            ).length;
            const isSelected = activeMobileCol?.name === col.name;

            return (
              <button
                key={col.name}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedMobileStatus(col.name)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4]'
                    : 'border-[#DFE1E6] bg-white text-[#44546F]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{ backgroundColor: col.color }}
                />
                <span>{col.name}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Active mobile column cards */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 bg-[#F7F8F9]">
          {activeMobileIssues.map((issue) => {
            const tags = parseTags(issue.tags).slice(0, 2);
            const assignees = issue.assignees || [];

            return (
              <article
                key={issue.issue_key}
                className="rounded-lg border border-[#E2E5E9] bg-white p-3.5 shadow-[0_1px_2px_rgba(9,30,66,0.08)]"
              >
                <button
                  type="button"
                  onClick={() => onSelectIssue(issue)}
                  onFocus={() => onPrefetchIssue?.(issue.issue_key)}
                  className="block w-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C66E4] rounded"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <IssueTypeIcon type={issue.issue_type} />
                      <span className="font-mono text-xs font-medium text-[#626F86] tabular-nums whitespace-nowrap">
                        {issue.issue_id || `#${issue.issue_key}`}
                      </span>
                    </span>
                    <SeverityIndicator severity={issue.severity} />
                  </div>

                  <p className="text-[14px] font-semibold leading-snug text-[#172B4D] line-clamp-2">
                    {issue.summary}
                  </p>

                  {tags.length > 0 || issue.sprint_name ? (
                    <p className="mt-1.5 truncate text-xs text-[#626F86]">
                      {tags.length > 0 ? tags.join(' · ') : issue.sprint_name}
                    </p>
                  ) : null}
                </button>

                <div className="mt-3 pt-2.5 border-t border-[#F1F2F4] flex items-center justify-between gap-2">
                  {assignees.length > 0 ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="flex items-center -space-x-1 shrink-0">
                        {assignees.slice(0, 2).map((person) => (
                          <AvatarCircle
                            key={person.user_id}
                            name={person.name}
                            email={person.email_id}
                            size="xs"
                          />
                        ))}
                      </div>
                      <span className="truncate text-xs font-medium text-[#44546F]">
                        {formatAssigneeSummary(assignees)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-[#8590A2]">Unassigned</span>
                  )}

                  <CustomSelect
                    ariaLabel={`Change status for ${issue.issue_id || issue.summary}`}
                    value={issue.status}
                    options={columns.map((c) => ({
                      value: c.name,
                      label: c.name,
                      color: c.color,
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

          {activeMobileCol && activeMobileIssues.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CFD5DC] bg-white px-4 py-8 text-center">
              <p className="text-sm font-medium text-[#44546F]">
                No issues in {activeMobileCol.name}
              </p>
              <p className="mt-1 text-xs text-[#626F86]">
                Create a new issue or switch columns to view other items.
              </p>
            </div>
          ) : null}

          {activeMobileCol ? (
            <button
              type="button"
              onClick={() => onCreateInStatus(activeMobileCol.name)}
              className="flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#CFD5DC] bg-white px-3 py-2.5 text-sm font-medium text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add issue to {activeMobileCol.name}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Desktop & tablet multi-column Kanban board (md+) */}
      <div className="board-scroll hidden md:flex flex-1 gap-3 overflow-x-auto overflow-y-hidden px-4 lg:px-5 py-4 bg-white">
        {columns.map((col) => {
          const colIssues = issues.filter(
            (i) => (i.status || 'New').trim().toLowerCase() === col.name.trim().toLowerCase()
          );
          const isOver = dragOverStatus === col.name;

          return (
            <section
              key={col.name}
              aria-label={`${col.name} column, ${colIssues.length} issues`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverStatus !== col.name) setDragOverStatus(col.name);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverStatus(null);
                }
              }}
              onDrop={(e) => handleDrop(e, col.name)}
              className={`flex h-full w-[272px] shrink-0 flex-col rounded-lg transition-colors ${
                isOver ? 'bg-[#E9F2FF] ring-2 ring-[#0C66E4]/40' : 'bg-[#F1F2F4]'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-3 pt-3 pb-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: col.color }}
                  />
                  <h2 className="truncate text-xs font-bold tracking-wide text-[#44546F] whitespace-nowrap">
                    {col.name}
                  </h2>
                  <span className="font-mono text-xs font-medium text-[#626F86] tabular-nums">
                    {colIssues.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onCreateInStatus(col.name)}
                  aria-label={`Create issue in ${col.name}`}
                  className="rounded p-1 text-[#626F86] hover:bg-[#DFE1E6] hover:text-[#172B4D] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Cards list */}
              <div className="board-scroll flex-1 overflow-y-auto px-2 pb-2 space-y-2">
                {colIssues.map((issue) => {
                  const tags = parseTags(issue.tags).slice(0, 2);
                  const assignees = issue.assignees || [];
                  const isDragging = draggingKey === issue.issue_key;

                  return (
                    <button
                      key={issue.issue_key}
                      type="button"
                      draggable
                      onDragStart={(e) => handleDragStart(e, issue)}
                      onDragEnd={() => {
                        setDraggingKey(null);
                        setDragOverStatus(null);
                      }}
                      onMouseEnter={() => onPrefetchIssue?.(issue.issue_key)}
                      onFocus={() => onPrefetchIssue?.(issue.issue_key)}
                      onClick={() => onSelectIssue(issue)}
                      className={`group block w-full rounded-md bg-white p-3 text-left shadow-[0_1px_2px_rgba(9,30,66,0.12)] transition-all hover:bg-[#FAFBFC] hover:shadow-[0_2px_6px_rgba(9,30,66,0.16)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C66E4] cursor-pointer ${
                        isDragging ? 'opacity-45 rotate-[1deg]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <IssueTypeIcon type={issue.issue_type} />
                          <span className="font-mono text-[11px] font-medium text-[#626F86] tabular-nums whitespace-nowrap">
                            {issue.issue_id || `#${issue.issue_key}`}
                          </span>
                        </span>
                        <SeverityIndicator severity={issue.severity} compact />
                      </div>

                      <p className="text-[13.5px] font-medium leading-snug text-[#172B4D] line-clamp-2 group-hover:text-[#0C66E4] transition-colors">
                        {issue.summary}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate text-[11px] text-[#626F86]">
                          {tags.length > 0 ? tags.join(' · ') : issue.sprint_name || 'No tags'}
                        </div>
                        {assignees.length > 0 ? (
                          <div
                            className="flex items-center gap-1.5 shrink-0 max-w-[130px]"
                            title={`Assigned to: ${assignees
                              .map((p) => p.name || p.email_id)
                              .join(', ')}`}
                          >
                            <div className="flex items-center -space-x-1 shrink-0">
                              {assignees.slice(0, 2).map((person) => (
                                <AvatarCircle
                                  key={person.user_id}
                                  name={person.name}
                                  email={person.email_id}
                                  size="xs"
                                />
                              ))}
                            </div>
                            <span className="truncate text-[11px] font-medium text-[#44546F]">
                              {formatAssigneeSummary(assignees)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#8590A2] shrink-0">Unassigned</span>
                        )}
                      </div>
                    </button>
                  );
                })}

                {colIssues.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[#CFD5DC] px-3 py-5 text-center text-xs text-[#626F86]">
                    Drop an issue here
                  </div>
                ) : null}
              </div>

              {/* Footer quick add */}
              <div className="p-2 pt-0 shrink-0">
                <button
                  type="button"
                  onClick={() => onCreateInStatus(col.name)}
                  className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#44546F] hover:bg-[#DFE1E6]/80 hover:text-[#172B4D] transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add issue</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
