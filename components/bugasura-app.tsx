'use client';

import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { DEFAULT_STATUSES, filterAndSortIssues, mergeMembers } from '@/lib/bugasura-utils';
import { bugasuraClient } from '@/lib/bugasura-client';
import {
  mergeAssigneesMapIntoIssues,
  queryKeys,
  type MembersData,
} from '@/lib/query-keys';
import { wsClient } from '@/lib/ws-client';
import { resolveAsyncWorkspaceSelection } from '@/lib/workspace-selection';
import {
  SAMPLE_ATTACHMENTS,
  SAMPLE_CURRENT_USER,
  SAMPLE_ISSUE_COMMENTS,
  SAMPLE_PROJECT_BUNDLES,
  SAMPLE_PROJECTS,
  SAMPLE_PROJECTS_BY_TEAM,
  SAMPLE_REQUIREMENT_COMMENTS,
  SAMPLE_TEAMS,
} from '@/lib/sample-data';
import type {
  ActiveView,
  AuthScheme,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraTeam,
  BugasuraUser,
  IssueFilters,
  WorkspaceMode,
} from '@/lib/types';
import {
  useFoldersQuery,
  useIssueMetaQueries,
  useIssuesQuery,
  useMembersQuery,
  usePrefetchIssueMeta,
  useProjectAssigneesQuery,
  useProjectsQuery,
  useRequirementCommentsQuery,
  useRequirementsQuery,
  useSessionQuery,
  useSprintsQuery,
  useTeamsQuery,
  useWebSocketSync,
} from '@/hooks/use-bugasura-queries';
import { useBugasuraMutations } from '@/hooks/use-bugasura-mutations';
import { BoardToolbar } from './board-toolbar';
import { ConnectScreen } from './connect-screen';
import { CreateIssueModal } from './create-issue-modal';
import { InlineErrorBanner } from './issue-icons';
import { IssueDetailModal } from './issue-detail-modal';
import { IssuesListView } from './issues-list-view';
import { KanbanBoard } from './kanban-board';
import { RequirementsView } from './requirements-view';
import { SprintsView } from './sprints-view';
import { TeamView } from './team-view';
import { WorkspaceShell } from './workspace-shell';

const INITIAL_FILTERS: IssueFilters = {
  search: '',
  sprintId: 'all',
  severity: 'all',
  issueType: 'all',
  assigneeId: 'all',
  sortBy: 'issue_id',
};

interface UiState {
  activeTeamId: number | null;
  activeProjectId: number | null;
  activeView: ActiveView;
  filters: IssueFilters;
  selectedIssueKey: number | null;
  selectedReqId: number | null;
  createIssueDefaults: { open: boolean; status?: string };
  globalError: string | null;
}

type UiAction =
  | { type: 'RESET_WORKSPACE'; teamId?: number | null; projectId?: number | null }
  | { type: 'SELECT_TEAM'; teamId: number }
  | { type: 'SELECT_PROJECT'; projectId: number }
  | { type: 'SELECT_VIEW'; view: ActiveView }
  | { type: 'SET_FILTERS'; filters: IssueFilters }
  | { type: 'PATCH_FILTERS'; patch: Partial<IssueFilters> }
  | { type: 'SELECT_ISSUE'; issueKey: number | null }
  | { type: 'SELECT_REQ'; requirementId: number | null }
  | { type: 'SET_CREATE_ISSUE'; open: boolean; status?: string }
  | { type: 'SET_ERROR'; error: string | null };

const INITIAL_UI_STATE: UiState = {
  activeTeamId: null,
  activeProjectId: null,
  activeView: 'board',
  filters: INITIAL_FILTERS,
  selectedIssueKey: null,
  selectedReqId: null,
  createIssueDefaults: { open: false },
  globalError: null,
};

function uiReducer(state: UiState, action: UiAction): UiState {
  switch (action.type) {
    case 'RESET_WORKSPACE':
      return {
        ...INITIAL_UI_STATE,
        activeTeamId: action.teamId ?? null,
        activeProjectId: action.projectId ?? null,
      };
    case 'SELECT_TEAM':
      return {
        ...state,
        activeTeamId: action.teamId,
        activeProjectId: null,
        filters: INITIAL_FILTERS,
        selectedIssueKey: null,
        selectedReqId: null,
      };
    case 'SELECT_PROJECT':
      return {
        ...state,
        activeProjectId: action.projectId,
        filters: INITIAL_FILTERS,
        selectedIssueKey: null,
        selectedReqId: null,
      };
    case 'SELECT_VIEW':
      return { ...state, activeView: action.view };
    case 'SET_FILTERS':
      return { ...state, filters: action.filters };
    case 'PATCH_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.patch } };
    case 'SELECT_ISSUE':
      return { ...state, selectedIssueKey: action.issueKey };
    case 'SELECT_REQ':
      return { ...state, selectedReqId: action.requirementId };
    case 'SET_CREATE_ISSUE':
      return { ...state, createIssueDefaults: { open: action.open, status: action.status } };
    case 'SET_ERROR':
      return { ...state, globalError: action.error };
  }
}

function seedSampleWorkspaceCache(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.setQueryData<BugasuraTeam[]>(queryKeys.teams('sample'), SAMPLE_TEAMS);

  for (const team of SAMPLE_TEAMS) {
    const teamProjects = SAMPLE_PROJECTS_BY_TEAM[team.team_id] || [];
    queryClient.setQueryData<BugasuraProject[]>(
      queryKeys.projects('sample', team.team_id),
      teamProjects
    );

    for (const project of teamProjects) {
      const bundle = SAMPLE_PROJECT_BUNDLES[project.project_id];
      if (!bundle) continue;

      queryClient.setQueryData<BugasuraIssue[]>(
        queryKeys.issues('sample', team.team_id, project.project_id),
        bundle.issues
      );
      queryClient.setQueryData<BugasuraSprint[]>(
        queryKeys.sprints('sample', team.team_id, project.project_id),
        bundle.sprints
      );
      queryClient.setQueryData<MembersData>(
        queryKeys.members('sample', team.team_id, project.project_id),
        {
          members: bundle.members,
          teamMembers: bundle.teamMembers,
        }
      );
      queryClient.setQueryData<BugasuraFolder[]>(
        queryKeys.folders('sample', team.team_id, project.project_id),
        bundle.folders
      );
      queryClient.setQueryData<BugasuraRequirement[]>(
        queryKeys.requirements('sample', team.team_id, project.project_id),
        bundle.requirements
      );

      for (const issue of bundle.issues) {
        queryClient.setQueryData(
          queryKeys.issueComments('sample', team.team_id, issue.issue_key),
          SAMPLE_ISSUE_COMMENTS[issue.issue_key] || []
        );
        queryClient.setQueryData(
          queryKeys.issueAttachments('sample', team.team_id, issue.issue_key),
          SAMPLE_ATTACHMENTS[issue.issue_key] || []
        );
        queryClient.setQueryData(
          queryKeys.issueAssignees('sample', team.team_id, issue.issue_key),
          issue.assignees || []
        );
      }

      for (const req of bundle.requirements) {
        queryClient.setQueryData(
          queryKeys.reqComments('sample', team.team_id, project.project_id, req.requirement_id),
          SAMPLE_REQUIREMENT_COMMENTS[req.requirement_id] || []
        );
      }
    }
  }
}

export function BugasuraApp() {
  const queryClient = useQueryClient();
  const [bootChecked, setBootChecked] = useState(false);
  const [modeOverride, setModeOverride] = useState<WorkspaceMode | null>(null);
  const [userOverride, setUserOverride] = useState<BugasuraUser | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [ui, dispatch] = useReducer(uiReducer, INITIAL_UI_STATE);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  const enterSampleMode = useCallback(() => {
    seedSampleWorkspaceCache(queryClient);
    setModeOverride('sample');
    setUserOverride(SAMPLE_CURRENT_USER);
    setAuthError(null);
    dispatch({
      type: 'RESET_WORKSPACE',
      teamId: SAMPLE_TEAMS[0].team_id,
      projectId: SAMPLE_PROJECTS[0].project_id,
    });
  }, [queryClient]);

  // Check ?autostart=1 once on mount without blocking SSR hydration
  useEffect(() => {
    let active = true;
    const init = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && active) {
        enterSampleMode();
      }
      if (active) setBootChecked(true);
    };
    void init();
    return () => {
      active = false;
    };
  }, [enterSampleMode]);

  const sessionQuery = useSessionQuery(bootChecked && modeOverride === null);

  const mode: WorkspaceMode | null =
    modeOverride ?? (sessionQuery.data?.authenticated ? 'live' : null);

  const currentUser: BugasuraUser | null =
    userOverride ?? (mode === 'sample' ? SAMPLE_CURRENT_USER : sessionQuery.data?.user ?? null);

  // 1. Teams load independently — switching teams never clears or re-fetches teams
  const teamsQuery = useTeamsQuery(mode);
  const loadedTeams = useMemo(() => teamsQuery.data || [], [teamsQuery.data]);

  const candidateTeamId = ui.activeTeamId ?? loadedTeams[0]?.team_id ?? null;

  // 2. Projects for the selected team load asynchronously & independently
  const projectsQuery = useProjectsQuery(mode, candidateTeamId);

  const resolvedWorkspace = useMemo(
    () =>
      resolveAsyncWorkspaceSelection({
        selectedTeamId: ui.activeTeamId,
        selectedProjectId: ui.activeProjectId,
        teams: loadedTeams,
        projects: projectsQuery.data,
        projectsPending: projectsQuery.isPending && !projectsQuery.isError,
      }),
    [
      ui.activeTeamId,
      ui.activeProjectId,
      loadedTeams,
      projectsQuery.data,
      projectsQuery.isPending,
      projectsQuery.isError,
    ]
  );

  const { teams, effectiveTeamId, projects, effectiveProjectId, isTeamProjectsLoading } =
    resolvedWorkspace;

  // Live WebSocket push rooms subscribe independently per resource
  const wsConnected = useWebSocketSync(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    ui.selectedIssueKey,
    ui.selectedReqId
  );

  // 3. Project slices ALL load asynchronously in parallel — none blocks another
  const issuesQuery = useIssuesQuery(mode, effectiveTeamId, effectiveProjectId, wsConnected);
  const sprintsQuery = useSprintsQuery(mode, effectiveTeamId, effectiveProjectId, wsConnected);
  const membersQuery = useMembersQuery(mode, effectiveTeamId, effectiveProjectId, wsConnected);
  const foldersQuery = useFoldersQuery(mode, effectiveTeamId, effectiveProjectId);
  const requirementsQuery = useRequirementsQuery(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    wsConnected
  );

  const rawIssues = useMemo(() => issuesQuery.data || [], [issuesQuery.data]);

  // 4. Issue assignees hydrate progressively in the background without blocking tasks
  const projectAssigneesQuery = useProjectAssigneesQuery(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    rawIssues
  );

  const issues = useMemo(
    () => mergeAssigneesMapIntoIssues(rawIssues, projectAssigneesQuery.data),
    [rawIssues, projectAssigneesQuery.data]
  );

  const activeTeam = teams.find((t) => Number(t.team_id) === Number(effectiveTeamId)) || null;
  const activeProject =
    projects.find((p) => Number(p.project_id) === Number(effectiveProjectId)) || null;

  const statuses = useMemo(
    () => (activeTeam?.statuses?.length ? activeTeam.statuses : DEFAULT_STATUSES),
    [activeTeam?.statuses]
  );

  const sprints = useMemo(() => sprintsQuery.data || [], [sprintsQuery.data]);
  const teamMembers = useMemo(
    () => membersQuery.data?.teamMembers || [],
    [membersQuery.data?.teamMembers]
  );
  const members = useMemo(() => {
    const base = membersQuery.data?.members || [];
    const issueAssignees = issues.flatMap((i) => i.assignees || []);
    return issueAssignees.length > 0 ? mergeMembers(base, issueAssignees) : base;
  }, [membersQuery.data?.members, issues]);
  const folders = useMemo(() => foldersQuery.data || [], [foldersQuery.data]);
  const requirements = useMemo(() => requirementsQuery.data || [], [requirementsQuery.data]);

  // Real-time WebSocket push (with automatic HTTP fallback) for open issue & requirement comments
  const issueMeta = useIssueMetaQueries(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    ui.selectedIssueKey,
    wsConnected
  );
  const activeReqCommentsQuery = useRequirementCommentsQuery(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    ui.selectedReqId,
    wsConnected
  );

  const prefetchIssueMeta = usePrefetchIssueMeta(mode, effectiveTeamId);

  const setGlobalError = useCallback((error: string | null) => {
    dispatch({ type: 'SET_ERROR', error });
  }, []);

  const mutations = useBugasuraMutations({
    mode,
    teamId: effectiveTeamId,
    projectId: effectiveProjectId,
    currentUser,
    projects,
    sprints,
    members,
    showToast,
    setGlobalError,
  });

  const handleSelectTeam = useCallback(
    (teamId: number) => {
      if (Number(teamId) === Number(effectiveTeamId)) return;
      dispatch({ type: 'SELECT_TEAM', teamId });
      const team = teams.find((t) => Number(t.team_id) === Number(teamId));
      if (team) showToast(`Switched team to ${team.team_name}`);
    },
    [effectiveTeamId, teams, showToast]
  );

  const handleSelectProject = useCallback(
    (projectId: number) => {
      if (Number(projectId) === Number(effectiveProjectId)) return;
      dispatch({ type: 'SELECT_PROJECT', projectId });
      const project = projects.find((p) => Number(p.project_id) === Number(projectId));
      if (project) showToast(`Switched project to ${project.project_name}`);
    },
    [effectiveProjectId, projects, showToast]
  );

  const handleConnect = async (scheme: AuthScheme, token: string) => {
    setConnecting(true);
    setAuthError(null);
    try {
      const res = await bugasuraClient.createSession(scheme, token);
      if (!res.authenticated || !res.user) {
        setAuthError('Could not authenticate with Bugasura.');
        return;
      }
      queryClient.setQueryData(queryKeys.session(), res);
      setUserOverride(res.user);
      setModeOverride('live');
      dispatch({ type: 'RESET_WORKSPACE' });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach server. Please try again.');
    } finally {
      setConnecting(false);
    }
  };

  const handleOAuthConnected = useCallback(async () => {
    setConnecting(true);
    setAuthError(null);
    try {
      const result = await sessionQuery.refetch();
      const data = result.data;
      if (data?.authenticated && data.user) {
        setUserOverride(data.user);
        setModeOverride('live');
        dispatch({ type: 'RESET_WORKSPACE' });
      } else {
        setAuthError('Could not confirm your Bugasura session. Please try again.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to confirm sign-in.');
    } finally {
      setConnecting(false);
    }
  }, [sessionQuery]);

  const handleDisconnect = async () => {
    wsClient.disconnect();
    if (mode === 'live') {
      await bugasuraClient.deleteSession().catch(() => undefined);
    }
    queryClient.removeQueries({ queryKey: queryKeys.all });
    queryClient.setQueryData(queryKeys.session(), { authenticated: false });
    setModeOverride(null);
    setUserOverride(null);
    dispatch({ type: 'RESET_WORKSPACE' });
  };

  const handleRefresh = async () => {
    if (mode === 'live') {
      setManualRefreshing(true);
      try {
        const tasks: Promise<unknown>[] = [
          queryClient.invalidateQueries({ queryKey: queryKeys.teams('live') }),
        ];
        if (effectiveTeamId) {
          tasks.push(
            queryClient.invalidateQueries({ queryKey: queryKeys.projects('live', effectiveTeamId) })
          );
        }
        if (effectiveTeamId && effectiveProjectId) {
          tasks.push(
            queryClient.invalidateQueries({
              queryKey: queryKeys.issues('live', effectiveTeamId, effectiveProjectId),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.sprints('live', effectiveTeamId, effectiveProjectId),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.members('live', effectiveTeamId, effectiveProjectId),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.folders('live', effectiveTeamId, effectiveProjectId),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.requirements('live', effectiveTeamId, effectiveProjectId),
            })
          );
        }
        if (effectiveTeamId && ui.selectedIssueKey !== null) {
          tasks.push(
            queryClient.invalidateQueries({
              queryKey: queryKeys.issueComments('live', effectiveTeamId, ui.selectedIssueKey),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.issueAttachments('live', effectiveTeamId, ui.selectedIssueKey),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.issueAssignees('live', effectiveTeamId, ui.selectedIssueKey),
            })
          );
        }
        await Promise.all(tasks);
      } finally {
        setManualRefreshing(false);
      }
    } else {
      showToast('Workspace refreshed');
    }
  };

  const visibleIssues = useMemo(
    () => filterAndSortIssues(issues, ui.filters, currentUser),
    [issues, ui.filters, currentUser]
  );

  const selectedIssue =
    ui.selectedIssueKey !== null
      ? issues.find((i) => Number(i.issue_key) === Number(ui.selectedIssueKey)) || null
      : null;

  const reqCommentsMap = useMemo<Record<number, BugasuraComment[]>>(() => {
    if (mode === 'sample' && effectiveTeamId && effectiveProjectId) {
      const map: Record<number, BugasuraComment[]> = {};
      for (const req of requirements) {
        const cached = queryClient.getQueryData<BugasuraComment[]>(
          queryKeys.reqComments('sample', effectiveTeamId, effectiveProjectId, req.requirement_id)
        );
        if (cached) map[req.requirement_id] = cached;
      }
      if (ui.selectedReqId && activeReqCommentsQuery.data) {
        map[ui.selectedReqId] = activeReqCommentsQuery.data;
      }
      return map;
    }
    return ui.selectedReqId && activeReqCommentsQuery.data
      ? { [ui.selectedReqId]: activeReqCommentsQuery.data }
      : {};
  }, [
    mode,
    effectiveTeamId,
    effectiveProjectId,
    requirements,
    queryClient,
    ui.selectedReqId,
    activeReqCommentsQuery.data,
  ]);

  // Surface the active view's own error without blocking unrelated views
  const activeViewError =
    mode === 'live'
      ? (teamsQuery.error instanceof Error ? teamsQuery.error.message : null) ||
        (projectsQuery.error instanceof Error ? projectsQuery.error.message : null) ||
        ((ui.activeView === 'board' || ui.activeView === 'list') && issuesQuery.error instanceof Error
          ? issuesQuery.error.message
          : null) ||
        (ui.activeView === 'sprints' && sprintsQuery.error instanceof Error
          ? sprintsQuery.error.message
          : null) ||
        (ui.activeView === 'requirements' && requirementsQuery.error instanceof Error
          ? requirementsQuery.error.message
          : null) ||
        (ui.activeView === 'team' && membersQuery.error instanceof Error
          ? membersQuery.error.message
          : null)
      : null;

  const queryError = ui.globalError || activeViewError;

  const booting = !bootChecked || (modeOverride === null && sessionQuery.isPending);

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8F9]">
        <p className="text-sm font-medium text-[#626F86]">Loading Bugasura Board...</p>
      </div>
    );
  }

  if (!mode) {
    return (
      <ConnectScreen
        onConnect={handleConnect}
        onOAuthConnected={handleOAuthConnected}
        onStartSample={enterSampleMode}
        connecting={connecting}
        error={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  const workspaceScopeKey = `${effectiveTeamId ?? 'none'}-${effectiveProjectId ?? 'none'}`;

  // Independent per-slice loading flags so slow/failed sibling APIs never freeze the current view
  const projectsLoading =
    (teamsQuery.isPending && !teamsQuery.isError) || isTeamProjectsLoading;
  const issuesLoading =
    projectsLoading ||
    (Boolean(effectiveProjectId) && issuesQuery.isPending && !issuesQuery.isError);
  const sprintsLoading =
    projectsLoading ||
    (Boolean(effectiveProjectId) && sprintsQuery.isPending && !sprintsQuery.isError);
  const requirementsLoading =
    projectsLoading ||
    (Boolean(effectiveProjectId) && requirementsQuery.isPending && !requirementsQuery.isError);
  const teamLoading =
    projectsLoading ||
    (Boolean(effectiveProjectId) && membersQuery.isPending && !membersQuery.isError);
  const boardLoading = issuesLoading || manualRefreshing;

  return (
    <WorkspaceShell
      mode={mode}
      currentUser={currentUser}
      teams={teams}
      activeTeamId={effectiveTeamId}
      onSelectTeam={handleSelectTeam}
      projects={projects}
      activeProjectId={effectiveProjectId}
      onSelectProject={handleSelectProject}
      loadingProjects={projectsLoading}
      switchingProject={issuesLoading}
      activeView={ui.activeView}
      onSelectView={(view) => dispatch({ type: 'SELECT_VIEW', view })}
      globalSearch={ui.filters.search}
      onGlobalSearchChange={(val) => dispatch({ type: 'PATCH_FILTERS', patch: { search: val } })}
      onOpenCreateIssue={() => dispatch({ type: 'SET_CREATE_ISSUE', open: true })}
      onDisconnect={handleDisconnect}
      issueCount={issues.length}
      sprintCount={sprints.length}
      requirementCount={requirements.length}
    >
      {queryError ? (
        <div className="px-4 lg:px-6 pt-3 shrink-0">
          <InlineErrorBanner
            message={queryError}
            onDismiss={() => dispatch({ type: 'SET_ERROR', error: null })}
          />
        </div>
      ) : null}

      {ui.activeView === 'board' || ui.activeView === 'list' ? (
        <BoardToolbar
          filters={ui.filters}
          onChange={(next) => dispatch({ type: 'SET_FILTERS', filters: next })}
          sprints={sprints}
          members={members}
          allIssues={issues}
          currentUser={currentUser}
          totalCount={issues.length}
          visibleCount={visibleIssues.length}
          loading={boardLoading}
          onRefresh={handleRefresh}
        />
      ) : null}

      {ui.activeView === 'board' ? (
        <KanbanBoard
          key={workspaceScopeKey}
          statuses={statuses}
          issues={visibleIssues}
          loading={boardLoading}
          onSelectIssue={(issue: BugasuraIssue) =>
            dispatch({ type: 'SELECT_ISSUE', issueKey: issue.issue_key })
          }
          onPrefetchIssue={prefetchIssueMeta}
          onMoveIssue={(issue, nextStatus) => mutations.updateIssue(issue, { status: nextStatus })}
          onCreateInStatus={(statusName) =>
            dispatch({ type: 'SET_CREATE_ISSUE', open: true, status: statusName })
          }
        />
      ) : null}

      {ui.activeView === 'list' ? (
        <IssuesListView
          key={workspaceScopeKey}
          statuses={statuses}
          issues={visibleIssues}
          loading={issuesLoading}
          sortBy={ui.filters.sortBy}
          onSortChange={(sortBy) => dispatch({ type: 'PATCH_FILTERS', patch: { sortBy } })}
          onSelectIssue={(issue: BugasuraIssue) =>
            dispatch({ type: 'SELECT_ISSUE', issueKey: issue.issue_key })
          }
          onPrefetchIssue={prefetchIssueMeta}
          onMoveIssue={(issue, nextStatus) => mutations.updateIssue(issue, { status: nextStatus })}
          onBulkDelete={async (keys) => {
            await mutations.deleteIssues(keys);
          }}
          onCreateIssue={() => dispatch({ type: 'SET_CREATE_ISSUE', open: true })}
        />
      ) : null}

      {ui.activeView === 'sprints' ? (
        <SprintsView
          key={workspaceScopeKey}
          sprints={sprints}
          issues={issues}
          loading={sprintsLoading}
          projectName={activeProject?.project_name}
          onCreateSprint={mutations.createSprint}
          onUpdateSprint={mutations.updateSprint}
          onOpenSprintOnBoard={(sprintId) => {
            dispatch({ type: 'PATCH_FILTERS', patch: { sprintId } });
            dispatch({ type: 'SELECT_VIEW', view: 'board' });
          }}
        />
      ) : null}

      {ui.activeView === 'requirements' ? (
        <RequirementsView
          key={workspaceScopeKey}
          requirements={requirements}
          folders={folders}
          loading={requirementsLoading}
          projectName={activeProject?.project_name}
          commentsByReq={reqCommentsMap}
          loadingCommentsFor={
            activeReqCommentsQuery.isPending && ui.selectedReqId ? ui.selectedReqId : null
          }
          onLoadComments={(reqId) => dispatch({ type: 'SELECT_REQ', requirementId: reqId })}
          onCreateRequirement={mutations.createRequirement}
          onUpdateRequirement={mutations.updateRequirement}
          onDeleteRequirement={mutations.deleteRequirement}
          onAddComment={mutations.addReqComment}
          onUpdateComment={mutations.updateReqComment}
          onDeleteComment={mutations.deleteReqComment}
        />
      ) : null}

      {ui.activeView === 'team' ? (
        <TeamView
          key={workspaceScopeKey}
          members={members}
          teamMembers={teamMembers}
          issues={issues}
          loading={teamLoading}
          teamName={activeTeam?.team_name}
          projectName={activeProject?.project_name}
        />
      ) : null}

      {selectedIssue ? (
        <IssueDetailModal
          key={`${workspaceScopeKey}-${selectedIssue.issue_key}`}
          issue={selectedIssue}
          statuses={statuses}
          sprints={sprints}
          members={members}
          comments={issueMeta.comments}
          attachments={issueMeta.attachments}
          assignees={issueMeta.assignees ?? selectedIssue.assignees ?? []}
          loadingMeta={issueMeta.loadingMeta}
          teamName={activeTeam?.team_name}
          projectId={effectiveProjectId}
          projectName={activeProject?.project_name}
          projectPrefix={activeProject?.issue_prefix}
          onNotify={showToast}
          onClose={() => dispatch({ type: 'SELECT_ISSUE', issueKey: null })}
          onUpdateIssue={mutations.updateIssue}
          onDeleteIssue={(key) => mutations.deleteIssues([key])}
          onAddAssignee={mutations.addAssignee}
          onRemoveAssignee={mutations.removeAssignee}
          onAddComment={mutations.addIssueComment}
          onUpdateComment={mutations.updateIssueComment}
          onDeleteComment={mutations.deleteIssueComment}
          onDeleteAttachment={mutations.deleteAttachment}
        />
      ) : null}

      {ui.createIssueDefaults.open ? (
        <CreateIssueModal
          key={workspaceScopeKey}
          statuses={statuses}
          sprints={sprints}
          members={members}
          currentUser={currentUser}
          defaultStatus={ui.createIssueDefaults.status}
          defaultSprintId={ui.filters.sprintId !== 'all' ? ui.filters.sprintId : undefined}
          onClose={() => dispatch({ type: 'SET_CREATE_ISSUE', open: false })}
          onSubmit={mutations.createIssue}
        />
      ) : null}

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[76px] lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 inline-flex items-center gap-2 rounded-md bg-[#172B4D] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-[#4BCE97] shrink-0" aria-hidden="true" />
          <span className="truncate">{toast}</span>
        </div>
      ) : null}
    </WorkspaceShell>
  );
}
