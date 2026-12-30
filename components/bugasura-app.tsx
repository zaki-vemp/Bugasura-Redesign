'use client';

import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { DEFAULT_STATUSES, filterAndSortIssues } from '@/lib/bugasura-utils';
import { bugasuraClient } from '@/lib/bugasura-client';
import { queryKeys, type ProjectData, type WorkspaceData } from '@/lib/query-keys';
import { wsClient } from '@/lib/ws-client';
import {
  SAMPLE_ATTACHMENTS,
  SAMPLE_CURRENT_USER,
  SAMPLE_FOLDERS,
  SAMPLE_ISSUE_COMMENTS,
  SAMPLE_ISSUES,
  SAMPLE_PROJECTS,
  SAMPLE_REQUIREMENT_COMMENTS,
  SAMPLE_REQUIREMENTS,
  SAMPLE_SPRINTS,
  SAMPLE_TEAMS,
  SAMPLE_USERS,
} from '@/lib/sample-data';
import type {
  ActiveView,
  AuthScheme,
  BugasuraComment,
  BugasuraIssue,
  BugasuraRequirement,
  BugasuraUser,
  IssueFilters,
  WorkspaceMode,
} from '@/lib/types';
import {
  useIssueMetaQueries,
  usePrefetchIssueMeta,
  useProjectQuery,
  useRequirementCommentsQuery,
  useRequirementsQuery,
  useSessionQuery,
  useWebSocketSync,
  useWorkspaceQuery,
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
  const teamId = SAMPLE_TEAMS[0].team_id;
  const projectId = SAMPLE_PROJECTS[0].project_id;

  const workspaceData: WorkspaceData = {
    teams: SAMPLE_TEAMS,
    activeTeamId: teamId,
    projects: SAMPLE_PROJECTS,
  };
  queryClient.setQueryData(queryKeys.workspace('sample', null), workspaceData);
  queryClient.setQueryData(queryKeys.workspace('sample', teamId), workspaceData);

  for (const project of SAMPLE_PROJECTS) {
    const projectIssues = SAMPLE_ISSUES.map((i) => ({ ...i, project_id: project.project_id }));
    const projectSprints = SAMPLE_SPRINTS.map((s) => ({ ...s, project_id: project.project_id }));
    queryClient.setQueryData<ProjectData>(
      queryKeys.project('sample', teamId, project.project_id),
      {
        statuses: DEFAULT_STATUSES,
        sprints: projectSprints,
        issues: projectIssues,
        members: SAMPLE_USERS,
        teamMembers: SAMPLE_USERS,
        folders: SAMPLE_FOLDERS,
      }
    );
    queryClient.setQueryData<BugasuraRequirement[]>(
      queryKeys.requirements('sample', teamId, project.project_id),
      SAMPLE_REQUIREMENTS.map((r) => ({ ...r, app_id: project.project_id }))
    );
  }

  for (const issue of SAMPLE_ISSUES) {
    queryClient.setQueryData(
      queryKeys.issueComments('sample', teamId, issue.issue_key),
      SAMPLE_ISSUE_COMMENTS[issue.issue_key] || []
    );
    queryClient.setQueryData(
      queryKeys.issueAttachments('sample', teamId, issue.issue_key),
      SAMPLE_ATTACHMENTS[issue.issue_key] || []
    );
    queryClient.setQueryData(
      queryKeys.issueAssignees('sample', teamId, issue.issue_key),
      issue.assignees || []
    );
  }

  for (const req of SAMPLE_REQUIREMENTS) {
    queryClient.setQueryData(
      queryKeys.reqComments('sample', teamId, projectId, req.requirement_id),
      SAMPLE_REQUIREMENT_COMMENTS[req.requirement_id] || []
    );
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

  // Server state powered by real WebSocket push + TanStack React Query cache
  const workspaceQuery = useWorkspaceQuery(mode, ui.activeTeamId);
  const teams = workspaceQuery.data?.teams || [];
  const effectiveTeamId =
    ui.activeTeamId ?? workspaceQuery.data?.activeTeamId ?? teams[0]?.team_id ?? null;
  const projects = workspaceQuery.data?.projects || [];
  const effectiveProjectId = ui.activeProjectId ?? projects[0]?.project_id ?? null;

  const wsConnected = useWebSocketSync(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    ui.selectedIssueKey,
    ui.selectedReqId
  );

  const projectQuery = useProjectQuery(mode, effectiveTeamId, effectiveProjectId, wsConnected);
  const requirementsQuery = useRequirementsQuery(
    mode,
    effectiveTeamId,
    effectiveProjectId,
    wsConnected
  );

  const statuses = projectQuery.data?.statuses?.length
    ? projectQuery.data.statuses
    : DEFAULT_STATUSES;
  const sprints = useMemo(() => projectQuery.data?.sprints || [], [projectQuery.data?.sprints]);
  const issues = useMemo(() => projectQuery.data?.issues || [], [projectQuery.data?.issues]);
  const members = useMemo(() => projectQuery.data?.members || [], [projectQuery.data?.members]);
  const teamMembers = projectQuery.data?.teamMembers || [];
  const folders = projectQuery.data?.folders || [];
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
    if (mode === 'live' && effectiveTeamId && effectiveProjectId) {
      setManualRefreshing(true);
      try {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: queryKeys.project('live', effectiveTeamId, effectiveProjectId),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.requirements('live', effectiveTeamId, effectiveProjectId),
          }),
          ui.selectedIssueKey !== null
            ? Promise.all([
                queryClient.invalidateQueries({
                  queryKey: queryKeys.issueComments('live', effectiveTeamId, ui.selectedIssueKey),
                }),
                queryClient.invalidateQueries({
                  queryKey: queryKeys.issueAttachments(
                    'live',
                    effectiveTeamId,
                    ui.selectedIssueKey
                  ),
                }),
                queryClient.invalidateQueries({
                  queryKey: queryKeys.issueAssignees('live', effectiveTeamId, ui.selectedIssueKey),
                }),
              ])
            : Promise.resolve(),
        ]);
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

  const activeTeam = teams.find((t) => t.team_id === effectiveTeamId);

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

  const queryError =
    ui.globalError ||
    (mode === 'live' && workspaceQuery.error instanceof Error
      ? workspaceQuery.error.message
      : null) ||
    (mode === 'live' && projectQuery.error instanceof Error ? projectQuery.error.message : null);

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

  // Only spin Refresh icon during initial load or user-triggered refresh (not silent background polls)
  const boardLoading = projectQuery.isPending || manualRefreshing;

  return (
    <WorkspaceShell
      mode={mode}
      currentUser={currentUser}
      teams={teams}
      activeTeamId={effectiveTeamId}
      onSelectTeam={(teamId) => dispatch({ type: 'SELECT_TEAM', teamId })}
      projects={projects}
      activeProjectId={effectiveProjectId}
      onSelectProject={(projectId) => dispatch({ type: 'SELECT_PROJECT', projectId })}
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
          statuses={statuses}
          issues={visibleIssues}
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
          sprints={sprints}
          issues={issues}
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
          requirements={requirements}
          folders={folders}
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
          members={members}
          teamMembers={teamMembers}
          issues={issues}
          teamName={activeTeam?.team_name}
        />
      ) : null}

      {selectedIssue ? (
        <IssueDetailModal
          key={selectedIssue.issue_key}
          issue={selectedIssue}
          statuses={statuses}
          sprints={sprints}
          members={members}
          comments={issueMeta.comments}
          attachments={issueMeta.attachments}
          assignees={issueMeta.assignees ?? selectedIssue.assignees ?? []}
          loadingMeta={issueMeta.loadingMeta}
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
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-md bg-[#172B4D] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-[#4BCE97]" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </WorkspaceShell>
  );
}
