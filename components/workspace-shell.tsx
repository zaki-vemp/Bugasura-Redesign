'use client';

import { useState, type ReactNode } from 'react';
import {
  Columns3,
  FileText,
  List,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveView,
  BugasuraProject,
  BugasuraTeam,
  BugasuraUser,
  WorkspaceMode,
} from '@/lib/types';
import { AvatarCircle } from './issue-icons';

interface WorkspaceShellProps {
  mode: WorkspaceMode;
  currentUser: BugasuraUser | null;
  teams: BugasuraTeam[];
  activeTeamId: number | null;
  onSelectTeam: (teamId: number) => void;
  projects: BugasuraProject[];
  activeProjectId: number | null;
  onSelectProject: (projectId: number) => void;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onOpenCreateIssue: () => void;
  onDisconnect: () => void;
  issueCount: number;
  sprintCount: number;
  requirementCount: number;
  children: ReactNode;
}

const VIEW_META: Record<ActiveView, { label: string }> = {
  board: { label: 'Board' },
  list: { label: 'List' },
  sprints: { label: 'Sprints' },
  requirements: { label: 'Requirements' },
  team: { label: 'Team' },
};

export function WorkspaceShell({
  mode,
  currentUser,
  teams,
  activeTeamId,
  onSelectTeam,
  projects,
  activeProjectId,
  onSelectProject,
  activeView,
  onSelectView,
  globalSearch,
  onGlobalSearchChange,
  onOpenCreateIssue,
  onDisconnect,
  issueCount,
  sprintCount,
  requirementCount,
  children,
}: WorkspaceShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeTeam = teams.find((t) => Number(t.team_id) === Number(activeTeamId)) || null;
  const activeProject =
    projects.find((p) => Number(p.project_id) === Number(activeProjectId)) || null;

  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: typeof Columns3;
    count?: number;
  }> = [
    { id: 'board', label: 'Board', icon: Columns3, count: issueCount },
    { id: 'list', label: 'List', icon: List, count: issueCount },
    { id: 'sprints', label: 'Sprints', icon: Repeat, count: sprintCount },
    { id: 'requirements', label: 'Requirements', icon: FileText, count: requirementCount },
    { id: 'team', label: 'Team', icon: Users },
  ];

  const handleNavClick = (view: ActiveView) => {
    onSelectView(view);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isMobile: boolean) => {
    const compact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-[#F7F8F9] border-r border-[#E2E5E9]">
        {/* Brand header */}
        <div className="flex h-14 items-center justify-between px-3.5 border-b border-[#EBECF0]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0C66E4] text-white">
              <Columns3 className="h-4 w-4" aria-hidden="true" />
            </div>
            {!compact ? (
              <span className="truncate text-[15px] font-bold tracking-tight text-[#172B4D] whitespace-nowrap">
                Bugasura Board
              </span>
            ) : null}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="rounded p-1.5 text-[#44546F] hover:bg-[#EBECF0] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex rounded p-1.5 text-[#626F86] hover:bg-[#EBECF0] hover:text-[#172B4D] cursor-pointer"
            >
              {compact ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* Team & Project selectors */}
        {!compact ? (
          <div className="space-y-3 px-3 py-4 border-b border-[#EBECF0]">
            <div>
              <label
                htmlFor={isMobile ? 'team-select-mobile' : 'team-select'}
                className="block text-[11px] font-semibold text-[#626F86] mb-1"
              >
                Team
              </label>
              <select
                id={isMobile ? 'team-select-mobile' : 'team-select'}
                value={activeTeamId ?? ''}
                onChange={(e) => onSelectTeam(Number(e.target.value))}
                className="w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-sm font-medium text-[#172B4D] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
              >
                {teams.map((team) => (
                  <option key={team.team_id} value={team.team_id}>
                    {team.team_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={isMobile ? 'project-select-mobile' : 'project-select'}
                className="block text-[11px] font-semibold text-[#626F86] mb-1"
              >
                Project
              </label>
              <select
                id={isMobile ? 'project-select-mobile' : 'project-select'}
                value={activeProjectId ?? ''}
                onChange={(e) => onSelectProject(Number(e.target.value))}
                className="w-full rounded-md border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-sm font-medium text-[#172B4D] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
              >
                {projects.length === 0 ? (
                  <option value="">No projects found</option>
                ) : (
                  projects.map((project) => (
                    <option key={project.project_id} value={project.project_id}>
                      {project.project_name} ({project.issue_prefix})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        ) : null}

        {/* Primary nav */}
        <nav aria-label="Workspace views" className="flex-1 space-y-0.5 px-2 py-3 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                title={compact ? item.label : undefined}
                className={`flex w-full items-center ${
                  compact ? 'justify-center px-2' : 'justify-between px-3'
                } rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#E9F2FF] text-[#0C66E4]'
                    : 'text-[#44546F] hover:bg-[#EBECF0] hover:text-[#172B4D]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!compact ? <span className="truncate">{item.label}</span> : null}
                </span>
                {!compact && typeof item.count === 'number' ? (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-[#0C66E4]' : 'text-[#626F86]'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* User / disconnect footer */}
        <div className="border-t border-[#EBECF0] p-3">
          {!compact ? (
            <div className="mb-2.5 flex items-center gap-2.5 min-w-0">
              <AvatarCircle
                name={
                  currentUser?.name ||
                  [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(' ')
                }
                email={currentUser?.email_id}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#172B4D]">
                  {currentUser?.name ||
                    [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(' ') ||
                    'Bugasura User'}
                </p>
                <p className="truncate text-[11px] text-[#626F86]">
                  {mode === 'sample' ? 'Sample workspace' : currentUser?.email_id}
                </p>
              </div>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onDisconnect}
            title={mode === 'sample' ? 'Connect Bugasura account' : 'Disconnect'}
            className={`flex w-full items-center ${
              compact ? 'justify-center' : 'justify-start gap-2'
            } rounded-md px-2.5 py-2 text-xs font-medium text-[#44546F] hover:bg-[#EBECF0] hover:text-[#172B4D] transition-colors whitespace-nowrap cursor-pointer`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!compact ? (
              <span>{mode === 'sample' ? 'Connect live account' : 'Disconnect'}</span>
            ) : null}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-[244px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close overlay"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-[#091E42]/45 cursor-pointer"
          />
          <aside className="relative z-10 w-[268px] max-w-[85vw] h-full shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar — 3 clean zones */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E2E5E9] bg-white px-4 lg:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-sm min-w-0 overflow-hidden"
            >
              <span className="hidden sm:inline truncate text-[#626F86] whitespace-nowrap">
                {activeTeam?.team_name || 'Workspace'}
              </span>
              <span className="hidden sm:inline text-[#8590A2]" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-[#172B4D] whitespace-nowrap">
                {activeProject?.project_name || 'Project'}
              </span>
              <span className="text-[#8590A2]" aria-hidden="true">
                /
              </span>
              <span className="text-[#44546F] whitespace-nowrap">
                {VIEW_META[activeView].label}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative hidden md:block w-56 lg:w-64">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#626F86]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search issues..."
                aria-label="Search issues"
                className="w-full rounded-md border border-[#DFE1E6] bg-[#F7F8F9] py-1.5 pl-8 pr-3 text-sm text-[#172B4D] placeholder:text-[#626F86] focus:border-[#0C66E4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
              />
            </div>

            <button
              type="button"
              onClick={onOpenCreateIssue}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0C66E4] px-3 sm:px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#0055CC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Create</span>
              <span className="hidden sm:inline">Create issue</span>
            </button>
          </div>
        </header>

        {/* Quiet sample-mode banner when previewing */}
        {mode === 'sample' ? (
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E5E9] bg-[#E9F2FF] px-4 lg:px-6 py-1.5 text-xs text-[#09326C]">
            <span className="truncate">
              Viewing sample data. Changes stay in your browser session until you connect a live
              Bugasura account.
            </span>
            <button
              type="button"
              onClick={onDisconnect}
              className="font-semibold text-[#0C66E4] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connect account
            </button>
          </div>
        ) : null}

        <main className="flex-1 min-h-0 overflow-hidden flex flex-col bg-white">{children}</main>
      </div>
    </div>
  );
}
