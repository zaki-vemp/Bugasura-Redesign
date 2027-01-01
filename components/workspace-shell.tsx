'use client';

import { useState, type ReactNode } from 'react';
import {
  Building2,
  ChevronsUpDown,
  Columns3,
  FileText,
  FolderKanban,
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
import { CustomSelect, type CustomSelectOption } from './custom-select';
import { AvatarCircle } from './issue-icons';
import { OfflineBanner, PWAInstallButton } from './pwa-install-button';
import { WorkspaceSwitcherModal } from './workspace-switcher';

interface WorkspaceShellProps {
  mode: WorkspaceMode;
  currentUser: BugasuraUser | null;
  teams: BugasuraTeam[];
  activeTeamId: number | null;
  onSelectTeam: (teamId: number) => void;
  projects: BugasuraProject[];
  activeProjectId: number | null;
  onSelectProject: (projectId: number) => void;
  loadingProjects?: boolean;
  switchingProject?: boolean;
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

const VIEW_META: Record<ActiveView, { label: string; shortLabel: string }> = {
  board: { label: 'Board', shortLabel: 'Board' },
  list: { label: 'List', shortLabel: 'List' },
  sprints: { label: 'Sprints', shortLabel: 'Sprints' },
  requirements: { label: 'Requirements', shortLabel: 'Specs' },
  team: { label: 'Team', shortLabel: 'Team' },
};

const TEAM_COLORS = ['#0C66E4', '#1F845A', '#6E5DC6', '#974F0C', '#006644', '#AE2A19'];

function teamColor(teamId: number): string {
  return TEAM_COLORS[Math.abs(Number(teamId) || 0) % TEAM_COLORS.length];
}

function teamInitials(name: string): string {
  const parts = (name || 'T').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function WorkspaceShell({
  mode,
  currentUser,
  teams,
  activeTeamId,
  onSelectTeam,
  projects,
  activeProjectId,
  onSelectProject,
  loadingProjects = false,
  switchingProject = false,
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
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const activeTeam = teams.find((t) => Number(t.team_id) === Number(activeTeamId)) || null;
  const activeProject =
    projects.find((p) => Number(p.project_id) === Number(activeProjectId)) || null;

  const teamOptions: CustomSelectOption[] = teams.map((team) => ({
    value: String(team.team_id),
    label: team.team_name,
    description: [
      team.team_members_count ? `${team.team_members_count} members` : null,
      team.plan || null,
    ]
      .filter(Boolean)
      .join(' · ') || undefined,
    icon: (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white"
        style={{ backgroundColor: teamColor(team.team_id) }}
      >
        {teamInitials(team.team_name)}
      </span>
    ),
  }));

  const projectOptions: CustomSelectOption[] = projects.map((project) => ({
    value: String(project.project_id),
    label: project.project_name,
    meta: project.issue_prefix || undefined,
    description: [project.platform_type, project.platform].filter(Boolean).join(' · ') || undefined,
  }));

  const navItems: Array<{
    id: ActiveView;
    label: string;
    shortLabel: string;
    icon: typeof Columns3;
    count?: number;
  }> = [
    { id: 'board', label: 'Board', shortLabel: 'Board', icon: Columns3, count: issueCount },
    { id: 'list', label: 'List', shortLabel: 'List', icon: List, count: issueCount },
    { id: 'sprints', label: 'Sprints', shortLabel: 'Sprints', icon: Repeat, count: sprintCount },
    {
      id: 'requirements',
      label: 'Requirements',
      shortLabel: 'Specs',
      icon: FileText,
      count: requirementCount,
    },
    { id: 'team', label: 'Team', shortLabel: 'Team', icon: Users },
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
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[#44546F] hover:bg-[#EBECF0] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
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

        {/* Team & Project selectors (cross-OS custom dropdowns + switcher dialog trigger) */}
        {!compact ? (
          <div className="px-3 py-3.5 border-b border-[#EBECF0] bg-[#F4F5F7]/65 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#626F86]">Workspace</span>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setSwitcherOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#0C66E4] hover:bg-[#E9F2FF] transition-colors cursor-pointer"
              >
                <ChevronsUpDown className="h-3 w-3" aria-hidden="true" />
                <span>Switch dialog</span>
              </button>
            </div>

            <div>
              <label
                htmlFor={isMobile ? 'team-select-mobile' : 'team-select'}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-[#626F86] mb-1"
              >
                <Building2 className="h-3 w-3 text-[#8590A2]" aria-hidden="true" />
                <span>Team</span>
              </label>
              <CustomSelect
                id={isMobile ? 'team-select-mobile' : 'team-select'}
                ariaLabel="Select team"
                value={activeTeamId ? String(activeTeamId) : ''}
                options={teamOptions}
                onChange={(val) => {
                  const id = Number(val);
                  if (Number.isFinite(id) && id > 0) onSelectTeam(id);
                }}
                placeholder="Select team"
                searchPlaceholder="Search teams..."
                emptyText="No teams found"
                variant="sidebar"
                size="sm"
                menuMinWidth={248}
              />
            </div>

            <div>
              <label
                htmlFor={isMobile ? 'project-select-mobile' : 'project-select'}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-[#626F86] mb-1"
              >
                <FolderKanban className="h-3 w-3 text-[#8590A2]" aria-hidden="true" />
                <span>Project</span>
              </label>
              <CustomSelect
                id={isMobile ? 'project-select-mobile' : 'project-select'}
                ariaLabel="Select project"
                value={activeProjectId ? String(activeProjectId) : ''}
                options={projectOptions}
                disabled={loadingProjects || projectOptions.length === 0}
                onChange={(val) => {
                  const id = Number(val);
                  if (Number.isFinite(id) && id > 0) {
                    onSelectProject(id);
                    if (isMobile) setMobileOpen(false);
                  }
                }}
                placeholder={loadingProjects ? 'Loading projects...' : 'No projects found'}
                searchPlaceholder="Search projects..."
                emptyText="No projects in this team"
                variant="sidebar"
                size="sm"
                menuMinWidth={248}
              />
            </div>
          </div>
        ) : (
          <div className="px-2 py-2.5 border-b border-[#EBECF0] flex justify-center">
            <button
              type="button"
              onClick={() => setSwitcherOpen(true)}
              aria-label="Switch team and project"
              title={`${activeTeam?.team_name || 'Team'} / ${activeProject?.project_name || 'Project'}`}
              className="flex h-9 w-9 items-center justify-center rounded-md text-xs font-bold text-white shadow-xs hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: teamColor(activeTeam?.team_id || 1) }}
            >
              {activeProject?.issue_prefix?.slice(0, 3) || teamInitials(activeTeam?.team_name || 'B')}
            </button>
          </div>
        )}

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
                } min-h-[44px] lg:min-h-0 rounded-md py-2.5 lg:py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
                    {switchingProject ? '…' : item.count}
                  </span>
                ) : null}
              </button>
            );
          })}

          {isMobile && mode === 'sample' ? (
            <div className="mt-4 mx-1 rounded-md border border-[#CCE0FF] bg-[#E9F2FF] p-3 text-xs text-[#09326C]">
              <p className="font-semibold">Sample workspace</p>
              <p className="mt-0.5 text-[11px] leading-relaxed">
                Changes stay in this session until you connect a live Bugasura account.
              </p>
            </div>
          ) : null}
        </nav>

        {/* User / PWA install / disconnect footer */}
        <div className="border-t border-[#EBECF0] p-3 pb-safe space-y-1.5">
          {!compact ? (
            <div className="mb-2 flex items-center gap-2.5 min-w-0">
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

          <PWAInstallButton variant="sidebar" compact={compact} />

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onDisconnect();
            }}
            title={mode === 'sample' ? 'Connect Bugasura account' : 'Disconnect'}
            className={`flex w-full min-h-[40px] lg:min-h-0 items-center ${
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
    <div className="flex h-[100dvh] w-full overflow-hidden bg-white">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-[252px]'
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
          <aside className="relative z-10 w-[292px] max-w-[86vw] h-full shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <OfflineBanner />

        {/* Top bar — compact 52px on mobile, 56px on desktop */}
        <header className="flex h-[52px] lg:h-14 shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-[#E2E5E9] bg-white px-2.5 sm:px-4 lg:px-6">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[#44546F] hover:bg-[#F1F2F4] cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-sm min-w-0 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                aria-label="Switch team and project"
                className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 -ml-1 text-left transition-colors hover:bg-[#F1F2F4] cursor-pointer"
              >
                <span className="hidden sm:inline truncate text-[#626F86] whitespace-nowrap max-w-[160px]">
                  {activeTeam?.team_name || 'Workspace'}
                </span>
                <span className="hidden sm:inline text-[#8590A2]" aria-hidden="true">
                  /
                </span>
                <span className="truncate font-semibold text-[#172B4D] whitespace-nowrap max-w-[160px] sm:max-w-[220px]">
                  {loadingProjects
                    ? 'Loading...'
                    : activeProject?.project_name || 'Select project'}
                </span>
                <ChevronsUpDown className="h-3.5 w-3.5 text-[#626F86] shrink-0" aria-hidden="true" />
              </button>
              <span className="hidden sm:inline text-[#8590A2]" aria-hidden="true">
                /
              </span>
              <span className="hidden sm:inline text-[#44546F] whitespace-nowrap">
                {VIEW_META[activeView].label}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="inline-flex min-h-[40px] lg:min-h-0 items-center gap-1.5 rounded-md bg-[#0C66E4] px-3 sm:px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#0055CC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">Create issue</span>
            </button>
          </div>
        </header>

        {/* Quiet sample-mode banner on tablet/desktop (kept in drawer on mobile to preserve sticky budget) */}
        {mode === 'sample' ? (
          <div className="hidden sm:flex items-center justify-between gap-3 border-b border-[#E2E5E9] bg-[#E9F2FF] px-4 lg:px-6 py-1.5 text-xs text-[#09326C]">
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

        <main className="flex-1 min-h-0 overflow-hidden flex flex-col bg-white pb-[calc(60px+env(safe-area-inset-bottom,0px))] lg:pb-0">
          {children}
        </main>
      </div>

      {/* Fixed mobile bottom tab bar (<= 60px + safe area) */}
      <nav
        aria-label="Mobile workspace navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E5E9] bg-white/95 backdrop-blur-sm pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#0C66E4]' : 'text-[#626F86] hover:text-[#172B4D]'
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[2px] rounded-b bg-[#0C66E4]"
                  />
                ) : null}
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full leading-tight">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Dedicated Team & Project Switcher Dialog */}
      <WorkspaceSwitcherModal
        open={switcherOpen}
        teams={teams}
        activeTeamId={activeTeamId}
        projects={projects}
        activeProjectId={activeProjectId}
        loadingProjects={loadingProjects}
        onSelectTeam={onSelectTeam}
        onSelectProject={onSelectProject}
        onClose={() => setSwitcherOpen(false)}
      />
    </div>
  );
}
