'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronsUpDown,
  FolderKanban,
  Search,
  X,
} from 'lucide-react';
import type { BugasuraProject, BugasuraTeam } from '@/lib/types';

interface WorkspaceSwitcherModalProps {
  open: boolean;
  teams: BugasuraTeam[];
  activeTeamId: number | null;
  projects: BugasuraProject[];
  activeProjectId: number | null;
  loadingProjects: boolean;
  onSelectTeam: (teamId: number) => void;
  onSelectProject: (projectId: number) => void;
  onClose: () => void;
}

const TEAM_COLORS = ['#0C66E4', '#1F845A', '#6E5DC6', '#974F0C', '#006644', '#AE2A19'];

function teamColor(teamId: number): string {
  return TEAM_COLORS[Math.abs(Number(teamId) || 0) % TEAM_COLORS.length];
}

function teamInitials(name: string): string {
  const parts = (name || 'T').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function WorkspaceSwitcherModal({
  open,
  teams,
  activeTeamId,
  projects,
  activeProjectId,
  loadingProjects,
  onSelectTeam,
  onSelectProject,
  onClose,
}: WorkspaceSwitcherModalProps) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const q = search.trim().toLowerCase();

  const filteredTeams = useMemo(() => {
    if (!q) return teams;
    return teams.filter((t) =>
      `${t.team_name} ${t.owner_name || ''} ${t.plan || ''}`.toLowerCase().includes(q)
    );
  }, [teams, q]);

  const filteredProjects = useMemo(() => {
    if (!q) return projects;
    return projects.filter((p) =>
      `${p.project_name} ${p.issue_prefix || ''} ${p.platform_type || ''} ${p.platform || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [projects, q]);

  const activeTeam = teams.find((t) => Number(t.team_id) === Number(activeTeamId)) || null;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#091E42]/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-switcher-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] sm:max-h-[82vh] w-full sm:max-w-2xl flex-col rounded-t-xl sm:rounded-xl border border-[#DFE1E6] bg-white shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EBECF0] px-4 sm:px-5 py-3.5 shrink-0">
          <div>
            <h2 id="workspace-switcher-title" className="text-base font-bold text-[#172B4D]">
              Switch team &amp; project
            </h2>
            <p className="text-xs text-[#626F86]">
              Selecting a team or project immediately updates Board, List, Sprints, Requirements, and Team.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team and project switcher"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-[#626F86] hover:bg-[#F1F2F4] hover:text-[#172B4D] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Search bar */}
        <div className="border-b border-[#EBECF0] bg-[#FAFBFC] px-4 sm:px-5 py-2.5 shrink-0">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#626F86]"
              aria-hidden="true"
            />
            <input
              type="search"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teams or projects..."
              aria-label="Search teams or projects"
              className="w-full min-h-[40px] rounded-lg border border-[#DFE1E6] bg-white py-2 pl-9 pr-3 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
            />
          </div>
        </div>

        {/* Split body: Teams on left, Projects on right */}
        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12 overflow-y-auto sm:overflow-hidden">
          {/* Teams column */}
          <section
            aria-label="Teams"
            className="sm:col-span-5 border-b sm:border-b-0 sm:border-r border-[#EBECF0] bg-[#FAFBFC] sm:overflow-y-auto p-3"
          >
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#626F86]">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Teams</span>
              </span>
              <span className="font-mono text-[11px] text-[#8590A2] tabular-nums">
                {filteredTeams.length}
              </span>
            </div>

            {filteredTeams.length === 0 ? (
              <p className="px-2 py-4 text-xs text-[#626F86]">No matching teams.</p>
            ) : (
              <div className="space-y-1">
                {filteredTeams.map((team) => {
                  const isActive = Number(team.team_id) === Number(activeTeamId);
                  return (
                    <button
                      key={team.team_id}
                      type="button"
                      onClick={() => {
                        if (!isActive) {
                          onSelectTeam(Number(team.team_id));
                        }
                      }}
                      aria-current={isActive ? 'true' : undefined}
                      className={`flex w-full min-h-[46px] items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#E9F2FF] text-[#09326C]'
                          : 'text-[#172B4D] hover:bg-[#EBECF0]/75'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white"
                          style={{ backgroundColor: teamColor(team.team_id) }}
                        >
                          {teamInitials(team.team_name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold leading-tight">
                            {team.team_name}
                          </span>
                          <span className="block truncate text-[11px] text-[#626F86]">
                            {[
                              team.team_members_count
                                ? `${team.team_members_count} members`
                                : null,
                              team.plan || null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Workspace team'}
                          </span>
                        </span>
                      </span>
                      {isActive ? (
                        <Check className="h-4 w-4 text-[#0C66E4] shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Projects column */}
          <section
            aria-label="Projects"
            className="sm:col-span-7 bg-white sm:overflow-y-auto p-3"
          >
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#626F86] truncate">
                <FolderKanban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {activeTeam ? `Projects in ${activeTeam.team_name}` : 'Projects'}
                </span>
              </span>
              <span className="font-mono text-[11px] text-[#8590A2] tabular-nums shrink-0">
                {loadingProjects ? '…' : filteredProjects.length}
              </span>
            </div>

            {loadingProjects ? (
              <div className="space-y-2 px-1 py-1">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-14 rounded-lg border border-[#EBECF0] bg-[#F7F8F9] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CFD5DC] px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#44546F]">No projects found</p>
                <p className="mt-1 text-xs text-[#626F86]">
                  {q
                    ? 'Try clearing your search query.'
                    : 'This team does not have any active projects yet.'}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredProjects.map((project) => {
                  const isActive = Number(project.project_id) === Number(activeProjectId);
                  const platformMeta = [project.platform_type, project.platform]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <button
                      key={project.project_id}
                      type="button"
                      onClick={() => {
                        onSelectProject(Number(project.project_id));
                        onClose();
                      }}
                      aria-current={isActive ? 'true' : undefined}
                      className={`flex w-full min-h-[52px] items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#09326C]'
                          : 'border-[#EBECF0] bg-white text-[#172B4D] hover:border-[#CFD5DC] hover:bg-[#F7F8F9]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-[11px] font-bold ${
                            isActive
                              ? 'bg-[#0C66E4] text-white'
                              : 'bg-[#F1F2F4] text-[#44546F]'
                          }`}
                        >
                          {project.issue_prefix || 'PRJ'}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold leading-snug">
                            {project.project_name}
                          </span>
                          <span className="block truncate text-xs text-[#626F86]">
                            {platformMeta || 'Bugasura project'}
                          </span>
                        </span>
                      </span>
                      {isActive ? (
                        <Check className="h-4 w-4 text-[#0C66E4] shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

interface SidebarWorkspaceCardProps {
  activeTeam: BugasuraTeam | null;
  activeProject: BugasuraProject | null;
  teamCount: number;
  projectCount: number;
  loadingProjects: boolean;
  onOpenSwitcher: () => void;
}

/**
 * Clean, unified workspace summary trigger for quick access to the full Team & Project dialog.
 */
export function SidebarWorkspaceSummaryButton({
  activeTeam,
  activeProject,
  teamCount,
  projectCount,
  loadingProjects,
  onOpenSwitcher,
}: SidebarWorkspaceCardProps) {
  return (
    <button
      type="button"
      onClick={onOpenSwitcher}
      aria-label="Open team and project switcher dialog"
      className="group flex w-full items-center justify-between gap-2.5 rounded-lg border border-[#DFE1E6] bg-white px-2.5 py-2 text-left shadow-[0_1px_2px_rgba(9,30,66,0.05)] transition-colors hover:border-[#0C66E4] hover:bg-[#FAFBFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C66E4]/30 cursor-pointer"
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white"
          style={{ backgroundColor: teamColor(activeTeam?.team_id || 1) }}
        >
          {activeProject?.issue_prefix?.slice(0, 3) || teamInitials(activeTeam?.team_name || 'B')}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold text-[#172B4D] leading-snug">
            {loadingProjects
              ? 'Loading projects...'
              : activeProject?.project_name || 'Select project'}
          </span>
          <span className="block truncate text-[11px] text-[#626F86] leading-snug">
            {activeTeam?.team_name || 'Select team'}
            {teamCount > 1 || projectCount > 1 ? ` · ${projectCount} proj` : ''}
          </span>
        </span>
      </span>
      <ChevronsUpDown
        className="h-4 w-4 shrink-0 text-[#626F86] group-hover:text-[#0C66E4]"
        aria-hidden="true"
      />
    </button>
  );
}
