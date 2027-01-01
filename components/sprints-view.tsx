'use client';

import { useState, type FormEvent } from 'react';
import { Calendar, Columns3, Pencil, Plus, X } from 'lucide-react';
import { formatShortDate } from '@/lib/bugasura-utils';
import type { BugasuraIssue, BugasuraSprint, SprintStatus } from '@/lib/types';
import { CustomSelect } from './custom-select';

interface SprintsViewProps {
  sprints: BugasuraSprint[];
  issues: BugasuraIssue[];
  loading?: boolean;
  projectName?: string;
  onCreateSprint: (input: {
    sprint_name: string;
    start_date: string;
    end_date: string;
    sprint_status: SprintStatus;
  }) => Promise<boolean>;
  onUpdateSprint: (
    sprintId: number,
    input: Partial<Pick<BugasuraSprint, 'sprint_name' | 'start_date' | 'end_date' | 'sprint_status'>>
  ) => Promise<boolean>;
  onOpenSprintOnBoard: (sprintId: number) => void;
}

const SPRINT_STATUSES: SprintStatus[] = ['SCHEDULED', 'IN PROGRESS', 'COMPLETED', 'CANCELLED'];

function formatSprintStatus(status: string): string {
  return status
    .toLowerCase()
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function SprintsView({
  sprints,
  issues,
  loading = false,
  projectName,
  onCreateSprint,
  onUpdateSprint,
  onOpenSprintOnBoard,
}: SprintsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BugasuraSprint | null>(null);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<SprintStatus>('SCHEDULED');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setStartDate(new Date().toISOString().slice(0, 10));
    const twoWeeks = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    setEndDate(twoWeeks);
    setStatus('SCHEDULED');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (sprint: BugasuraSprint) => {
    setEditing(sprint);
    setName(sprint.sprint_name);
    setStartDate(sprint.start_date || '');
    setEndDate(sprint.end_date || '');
    setStatus(sprint.sprint_status || 'SCHEDULED');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 5) {
      setFormError('Sprint name must be at least 5 characters.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const ok = editing
      ? await onUpdateSprint(editing.sprint_id, {
          sprint_name: name.trim(),
          start_date: startDate,
          end_date: endDate,
          sprint_status: status,
        })
      : await onCreateSprint({
          sprint_name: name.trim(),
          start_date: startDate,
          end_date: endDate,
          sprint_status: status,
        });
    setSaving(false);
    if (ok) setModalOpen(false);
  };

  return (
    <div className="board-scroll flex-1 overflow-y-auto p-4 lg:p-6 bg-white">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#EBECF0]">
          <div>
            <h1 className="text-xl font-bold text-[#172B4D]">
              Sprints{projectName ? ` · ${projectName}` : ''}
            </h1>
            <p className="mt-1 text-sm text-[#626F86]">
              Plan iterations, update sprint dates, or jump directly to the filtered board.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0C66E4] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#0055CC] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New sprint</span>
          </button>
        </div>

        {loading && sprints.length === 0 ? (
          <div className="mt-5 space-y-2.5 animate-pulse">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-20 rounded-lg bg-[#F1F2F4]" />
            ))}
          </div>
        ) : sprints.length === 0 ? (
          <div className="mt-12 rounded-lg border border-dashed border-[#CFD5DC] p-10 text-center">
            <p className="text-sm font-medium text-[#172B4D]">No sprints yet</p>
            <p className="mt-1 text-xs text-[#626F86]">
              Bugasura requires a sprint to attach issues. Create your first sprint to get started.
            </p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[#EBECF0] border border-[#E2E5E9] rounded-lg overflow-hidden">
            {sprints.map((sprint) => {
              const sprintIssues = issues.filter(
                (i) => Number(i.sprint_id) === Number(sprint.sprint_id)
              );
              const doneCount = sprintIssues.filter((i) =>
                ['fixed', 'closed', 'resolved', 'done', 'verified'].includes(
                  (i.status || '').toLowerCase()
                )
              ).length;
              const progressPct =
                sprintIssues.length > 0
                  ? Math.round((doneCount / sprintIssues.length) * 100)
                  : 0;

              return (
                <div
                  key={sprint.sprint_id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white px-5 py-4 hover:bg-[#FAFBFC] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#626F86]">
                      <h2 className="text-[15px] font-semibold text-[#172B4D]">
                        {sprint.sprint_name}
                      </h2>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          sprint.sprint_status === 'IN PROGRESS'
                            ? 'text-[#0C66E4]'
                            : sprint.sprint_status === 'COMPLETED'
                              ? 'text-[#1F845A]'
                              : 'text-[#626F86]'
                        }`}
                      >
                        {formatSprintStatus(sprint.sprint_status)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#626F86]">
                      {sprint.start_date || sprint.end_date ? (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatShortDate(sprint.start_date)} — {formatShortDate(sprint.end_date)}
                        </span>
                      ) : null}
                      <span className="tabular-nums">
                        {sprintIssues.length} {sprintIssues.length === 1 ? 'issue' : 'issues'}
                      </span>
                      {sprintIssues.length > 0 ? (
                        <span className="tabular-nums">{progressPct}% resolved</span>
                      ) : null}
                    </div>

                    {sprintIssues.length > 0 ? (
                      <div className="mt-2.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[#EBECF0]">
                        <div
                          className="h-full rounded-full bg-[#1F845A] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {sprint.sprint_status === 'SCHEDULED' ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSprint(sprint.sprint_id, { sprint_status: 'IN PROGRESS' })
                        }
                        className="min-h-[40px] sm:min-h-0 rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#172B4D] hover:bg-[#F1F2F4] cursor-pointer"
                      >
                        Start sprint
                      </button>
                    ) : null}
                    {sprint.sprint_status === 'IN PROGRESS' ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSprint(sprint.sprint_id, { sprint_status: 'COMPLETED' })
                        }
                        className="min-h-[40px] sm:min-h-0 rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F845A] hover:bg-[#DCFFF1] cursor-pointer"
                      >
                        Complete
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onOpenSprintOnBoard(sprint.sprint_id)}
                      className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md bg-[#E9F2FF] px-3 py-1.5 text-xs font-semibold text-[#0C66E4] hover:bg-[#CCE0FF] cursor-pointer"
                    >
                      <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open board</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(sprint)}
                      aria-label={`Edit ${sprint.sprint_name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md p-1.5 text-[#626F86] hover:bg-[#EBECF0] hover:text-[#172B4D] cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#091E42]/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sprint-modal-title"
        >
          <div className="flex max-h-[92dvh] w-full sm:max-w-md flex-col rounded-t-xl sm:rounded-lg bg-white shadow-xl border border-[#E2E5E9] overflow-hidden pb-safe">
            <div className="flex items-center justify-between border-b border-[#EBECF0] px-5 py-3.5 shrink-0">
              <h2 id="sprint-modal-title" className="text-base font-bold text-[#172B4D]">
                {editing ? 'Edit sprint' : 'Create sprint'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-[#626F86] hover:bg-[#F1F2F4] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
              {formError ? (
                <p className="rounded-md bg-[#FFECEB] px-3 py-2 text-xs text-[#AE2A19]">
                  {formError}
                </p>
              ) : null}
              <div>
                <label htmlFor="sprint-name" className="block text-xs font-semibold text-[#44546F] mb-1">
                  Sprint name
                </label>
                <input
                  id="sprint-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sprint 16 · Checkout polish"
                  className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sprint-start" className="block text-xs font-semibold text-[#44546F] mb-1">
                    Start date
                  </label>
                  <input
                    id="sprint-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sprint-end" className="block text-xs font-semibold text-[#44546F] mb-1">
                    End date
                  </label>
                  <input
                    id="sprint-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-md border border-[#CFD5DC] px-3 py-2 text-sm text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="sprint-status" className="block text-xs font-semibold text-[#44546F] mb-1">
                  Status
                </label>
                <CustomSelect
                  id="sprint-status"
                  ariaLabel="Sprint status"
                  value={status}
                  options={SPRINT_STATUSES.map((s) => ({
                    value: s,
                    label: formatSprintStatus(s),
                  }))}
                  onChange={(val) => setStatus(val as SprintStatus)}
                  size="md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md px-3.5 py-2 text-sm font-medium text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#0C66E4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0055CC] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create sprint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
