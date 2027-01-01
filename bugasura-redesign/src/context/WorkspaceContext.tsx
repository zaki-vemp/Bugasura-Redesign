import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AuthScheme,
  BugasuraAttachment,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraStatus,
  BugasuraTeam,
  BugasuraUser,
  IssueFilters,
  SprintStatus,
  WorkspaceMode,
} from '../types/bugasura';
import { BugasuraMobileClient } from '../lib/bugasura-api';
import { clearCredentials, loadCredentials, saveCredentials } from '../lib/storage';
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
} from '../lib/sample-data';
import { DEFAULT_STATUSES, filterAndSortIssues } from '../lib/utils';

export const INITIAL_FILTERS: IssueFilters = {
  search: '',
  sprintId: 'all',
  severity: 'all',
  issueType: 'all',
  assigneeId: 'all',
  sortBy: 'issue_id',
};

interface ProjectBundle {
  statuses: BugasuraStatus[];
  sprints: BugasuraSprint[];
  issues: BugasuraIssue[];
  members: BugasuraUser[];
  folders: BugasuraFolder[];
}

interface WorkspaceContextValue {
  booting: boolean;
  mode: WorkspaceMode | null;
  currentUser: BugasuraUser | null;
  connecting: boolean;
  authError: string | null;
  clearAuthError: () => void;
  connectLive: (scheme: AuthScheme, token: string) => Promise<boolean>;
  startSample: () => void;
  disconnect: () => Promise<void>;

  teams: BugasuraTeam[];
  activeTeamId: number | null;
  selectTeam: (teamId: number) => void;
  projects: BugasuraProject[];
  activeProjectId: number | null;
  selectProject: (projectId: number) => void;

  statuses: BugasuraStatus[];
  sprints: BugasuraSprint[];
  issues: BugasuraIssue[];
  visibleIssues: BugasuraIssue[];
  members: BugasuraUser[];
  folders: BugasuraFolder[];
  requirements: BugasuraRequirement[];

  filters: IssueFilters;
  setFilters: (next: IssueFilters) => void;
  patchFilters: (patch: Partial<IssueFilters>) => void;

  loadingProject: boolean;
  refreshProject: () => Promise<void>;

  // Issue mutations
  createIssue: (payload: {
    summary: string;
    description: string;
    status: string;
    severity: string;
    issue_type: string;
    sprint_id: number;
    tags?: string;
    assignee_ids?: number[];
    device_name?: string;
    os_name?: string;
    browser_name?: string;
  }) => Promise<string | null>;
  updateIssue: (issue: BugasuraIssue, patch: Partial<BugasuraIssue>) => Promise<string | null>;
  deleteIssue: (issueKey: number) => Promise<string | null>;

  // Issue details
  fetchIssueMeta: (issueKey: number) => Promise<{
    comments: BugasuraComment[];
    attachments: BugasuraAttachment[];
    assignees: BugasuraUser[];
  }>;
  addAssignee: (issueKey: number, userId: number) => Promise<string | null>;
  removeAssignee: (issueKey: number, userId: number) => Promise<string | null>;
  addIssueComment: (issueKey: number, text: string, isPublic: boolean) => Promise<string | null>;
  updateIssueComment: (issueKey: number, commentId: number, text: string) => Promise<string | null>;
  deleteIssueComment: (issueKey: number, commentId: number) => Promise<string | null>;
  deleteAttachment: (issueKey: number, fileName: string) => Promise<string | null>;

  // Sprints
  createSprint: (input: {
    sprint_name: string;
    start_date: string;
    end_date: string;
    sprint_status: SprintStatus;
  }) => Promise<string | null>;
  updateSprint: (
    sprintId: number,
    patch: Partial<Pick<BugasuraSprint, 'sprint_name' | 'start_date' | 'end_date' | 'sprint_status'>>
  ) => Promise<string | null>;

  // Requirements
  fetchRequirementComments: (requirementId: number) => Promise<BugasuraComment[]>;
  createRequirement: (input: {
    title: string;
    details: string;
    folder_id: number;
    priority: string;
    severity: string;
    tags: string;
  }) => Promise<string | null>;
  updateRequirement: (
    req: BugasuraRequirement,
    patch: Partial<BugasuraRequirement>
  ) => Promise<string | null>;
  deleteRequirement: (req: BugasuraRequirement) => Promise<string | null>;
  addRequirementComment: (
    requirementId: number,
    comment: string,
    parentCommentId?: number | null
  ) => Promise<string | null>;
  updateRequirementComment: (
    requirementId: number,
    commentId: number,
    comment: string
  ) => Promise<string | null>;
  deleteRequirementComment: (requirementId: number, commentId: number) => Promise<string | null>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [booting, setBooting] = useState(true);
  const [mode, setMode] = useState<WorkspaceMode | null>(null);
  const [client, setClient] = useState<BugasuraMobileClient | null>(null);
  const [currentUser, setCurrentUser] = useState<BugasuraUser | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTeamId, setActiveTeamId] = useState<number | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [filters, setFilters] = useState<IssueFilters>(INITIAL_FILTERS);

  // Sample-mode local state mirrors
  const [sampleIssues, setSampleIssues] = useState<BugasuraIssue[]>(SAMPLE_ISSUES);
  const [sampleSprints, setSampleSprints] = useState<BugasuraSprint[]>(SAMPLE_SPRINTS);
  const [sampleReqs, setSampleReqs] = useState<BugasuraRequirement[]>(SAMPLE_REQUIREMENTS);
  const [sampleComments, setSampleComments] = useState<Record<number, BugasuraComment[]>>(
    SAMPLE_ISSUE_COMMENTS
  );
  const [sampleAttachments, setSampleAttachments] = useState<Record<number, BugasuraAttachment[]>>(
    SAMPLE_ATTACHMENTS
  );
  const [sampleReqComments, setSampleReqComments] = useState<Record<number, BugasuraComment[]>>(
    SAMPLE_REQUIREMENT_COMMENTS
  );

  // Attempt auto-restore of stored credentials on launch
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const creds = await loadCredentials();
        if (creds && active) {
          const api = new BugasuraMobileClient(creds.scheme, creds.token);
          const user = await api.getCurrentUser();
          if (active) {
            setClient(api);
            setCurrentUser(user);
            setMode('live');
          }
        }
      } catch {
        await clearCredentials();
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const connectLive = useCallback(async (scheme: AuthScheme, token: string): Promise<boolean> => {
    setConnecting(true);
    setAuthError(null);
    try {
      const api = new BugasuraMobileClient(scheme, token);
      const user = await api.getCurrentUser();
      await saveCredentials({ scheme, token });
      setClient(api);
      setCurrentUser(user);
      setMode('live');
      setActiveTeamId(null);
      setActiveProjectId(null);
      setFilters(INITIAL_FILTERS);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to connect to Bugasura.');
      return false;
    } finally {
      setConnecting(false);
    }
  }, []);

  const startSample = useCallback(() => {
    setAuthError(null);
    setClient(null);
    setCurrentUser(SAMPLE_CURRENT_USER);
    setSampleIssues(SAMPLE_ISSUES);
    setSampleSprints(SAMPLE_SPRINTS);
    setSampleReqs(SAMPLE_REQUIREMENTS);
    setSampleComments(SAMPLE_ISSUE_COMMENTS);
    setSampleAttachments(SAMPLE_ATTACHMENTS);
    setSampleReqComments(SAMPLE_REQUIREMENT_COMMENTS);
    setActiveTeamId(SAMPLE_TEAMS[0].team_id);
    setActiveProjectId(SAMPLE_PROJECTS[0].project_id);
    setFilters(INITIAL_FILTERS);
    setMode('sample');
  }, []);

  const disconnect = useCallback(async () => {
    await clearCredentials();
    queryClient.clear();
    setClient(null);
    setCurrentUser(null);
    setMode(null);
    setActiveTeamId(null);
    setActiveProjectId(null);
    setFilters(INITIAL_FILTERS);
  }, [queryClient]);

  // Live workspace queries
  const teamsQuery = useQuery({
    queryKey: ['mobile', 'teams'],
    enabled: mode === 'live' && Boolean(client),
    queryFn: () => client!.listTeams(),
    staleTime: 60_000,
  });

  const teams = mode === 'sample' ? SAMPLE_TEAMS : teamsQuery.data || [];
  const effectiveTeamId = activeTeamId ?? teams[0]?.team_id ?? null;

  const projectsQuery = useQuery({
    queryKey: ['mobile', 'projects', effectiveTeamId],
    enabled: mode === 'live' && Boolean(client) && effectiveTeamId !== null,
    queryFn: () => client!.listProjects(effectiveTeamId!),
    staleTime: 60_000,
  });

  const projects = mode === 'sample' ? SAMPLE_PROJECTS : projectsQuery.data || [];
  const effectiveProjectId = activeProjectId ?? projects[0]?.project_id ?? null;

  const projectQuery = useQuery<ProjectBundle>({
    queryKey: ['mobile', 'project', effectiveTeamId, effectiveProjectId],
    enabled:
      mode === 'live' && Boolean(client) && effectiveTeamId !== null && effectiveProjectId !== null,
    queryFn: async () => {
      const [statuses, sprints, issues, members, folders] = await Promise.all([
        client!.listStatuses(effectiveTeamId!),
        client!.listSprints(effectiveTeamId!, effectiveProjectId!),
        client!.listIssues(effectiveTeamId!, effectiveProjectId!),
        client!.listMembers(effectiveTeamId!, effectiveProjectId!),
        client!.listFolders(effectiveTeamId!, effectiveProjectId!),
      ]);
      return { statuses, sprints, issues, members, folders };
    },
    staleTime: 20_000,
    refetchInterval: 30_000,
  });

  const requirementsQuery = useQuery<BugasuraRequirement[]>({
    queryKey: ['mobile', 'requirements', effectiveTeamId, effectiveProjectId],
    enabled:
      mode === 'live' && Boolean(client) && effectiveTeamId !== null && effectiveProjectId !== null,
    queryFn: () => client!.listRequirements(effectiveTeamId!, effectiveProjectId!),
    staleTime: 30_000,
  });

  const statuses =
    mode === 'sample'
      ? DEFAULT_STATUSES
      : projectQuery.data?.statuses?.length
        ? projectQuery.data.statuses
        : DEFAULT_STATUSES;
  const sprints = mode === 'sample' ? sampleSprints : projectQuery.data?.sprints || [];
  const issues = mode === 'sample' ? sampleIssues : projectQuery.data?.issues || [];
  const members = mode === 'sample' ? SAMPLE_USERS : projectQuery.data?.members || [];
  const folders = mode === 'sample' ? SAMPLE_FOLDERS : projectQuery.data?.folders || [];
  const requirements = mode === 'sample' ? sampleReqs : requirementsQuery.data || [];

  const visibleIssues = useMemo(
    () => filterAndSortIssues(issues, filters, currentUser),
    [issues, filters, currentUser]
  );

  const invalidateProject = useCallback(async () => {
    if (mode !== 'live' || effectiveTeamId === null || effectiveProjectId === null) return;
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['mobile', 'project', effectiveTeamId, effectiveProjectId],
      }),
      queryClient.invalidateQueries({
        queryKey: ['mobile', 'requirements', effectiveTeamId, effectiveProjectId],
      }),
    ]);
  }, [mode, effectiveTeamId, effectiveProjectId, queryClient]);

  const selectTeam = useCallback((teamId: number) => {
    setActiveTeamId(teamId);
    setActiveProjectId(null);
    setFilters(INITIAL_FILTERS);
  }, []);

  const selectProject = useCallback((projectId: number) => {
    setActiveProjectId(projectId);
    setFilters(INITIAL_FILTERS);
  }, []);

  const patchFilters = useCallback((patch: Partial<IssueFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const createIssue: WorkspaceContextValue['createIssue'] = useCallback(
    async (payload) => {
      if (mode === 'sample') {
        const nextKey =
          sampleIssues.reduce((m, i) => Math.max(m, Number(i.issue_key)), 1000) + 1;
        const prefix =
          projects.find((p) => p.project_id === effectiveProjectId)?.issue_prefix || 'CHK';
        const sprintName = sprints.find((s) => s.sprint_id === payload.sprint_id)?.sprint_name;
        const selectedAssignees = members.filter((m) =>
          (payload.assignee_ids || []).includes(Number(m.user_id))
        );
        const created: BugasuraIssue = {
          issue_key: nextKey,
          issue_id: `${prefix}-${nextKey - 900}`,
          summary: payload.summary,
          description: payload.description,
          status: payload.status,
          severity: payload.severity,
          issue_type: payload.issue_type,
          sprint_id: payload.sprint_id,
          sprint_name: sprintName,
          tags: payload.tags || '',
          assignees: selectedAssignees,
          creator_name: currentUser?.name || 'You',
          created_date: new Date().toISOString(),
          device_name: payload.device_name,
          os_name: payload.os_name,
          browser_name: payload.browser_name,
        };
        setSampleIssues((prev) => [created, ...prev]);
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.createIssue(effectiveTeamId, effectiveProjectId, payload);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to create issue.';
      }
    },
    [mode, sampleIssues, projects, effectiveProjectId, sprints, members, currentUser, client, effectiveTeamId, invalidateProject]
  );

  const updateIssue: WorkspaceContextValue['updateIssue'] = useCallback(
    async (issue, patch) => {
      if (mode === 'sample') {
        const sprintName =
          patch.sprint_id !== undefined
            ? sprints.find((s) => Number(s.sprint_id) === Number(patch.sprint_id))?.sprint_name
            : issue.sprint_name;
        setSampleIssues((prev) =>
          prev.map((i) =>
            i.issue_key === issue.issue_key
              ? { ...i, ...patch, sprint_name: sprintName, last_modified_date: new Date().toISOString() }
              : i
          )
        );
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      // Optimistic update
      const key = ['mobile', 'project', effectiveTeamId, effectiveProjectId];
      const prev = queryClient.getQueryData<ProjectBundle>(key);
      if (prev) {
        queryClient.setQueryData<ProjectBundle>(key, {
          ...prev,
          issues: prev.issues.map((i) =>
            i.issue_key === issue.issue_key ? { ...i, ...patch } : i
          ),
        });
      }
      try {
        await client.updateIssue(effectiveTeamId, effectiveProjectId, issue.issue_key, patch);
        await invalidateProject();
        return null;
      } catch (err) {
        if (prev) queryClient.setQueryData(key, prev);
        return err instanceof Error ? err.message : 'Failed to update issue.';
      }
    },
    [mode, sprints, client, effectiveTeamId, effectiveProjectId, queryClient, invalidateProject]
  );

  const deleteIssue = useCallback(
    async (issueKey: number) => {
      if (mode === 'sample') {
        setSampleIssues((prev) => prev.filter((i) => i.issue_key !== issueKey));
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.deleteIssues(effectiveTeamId, effectiveProjectId, [issueKey]);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to delete issue.';
      }
    },
    [mode, client, effectiveTeamId, effectiveProjectId, invalidateProject]
  );

  const fetchIssueMeta = useCallback(
    async (issueKey: number) => {
      if (mode === 'sample') {
        const found = sampleIssues.find((i) => i.issue_key === issueKey);
        return {
          comments: sampleComments[issueKey] || [],
          attachments: sampleAttachments[issueKey] || [],
          assignees: found?.assignees || [],
        };
      }
      if (!client || effectiveTeamId === null) {
        return { comments: [], attachments: [], assignees: [] };
      }
      const [comments, attachments, assignees] = await Promise.all([
        client.listIssueComments(effectiveTeamId, issueKey).catch(() => []),
        client.listAttachments(effectiveTeamId, issueKey).catch(() => []),
        client.listAssignees(effectiveTeamId, issueKey).catch(() => []),
      ]);
      return { comments, attachments, assignees };
    },
    [mode, sampleIssues, sampleComments, sampleAttachments, client, effectiveTeamId]
  );

  const addAssignee = useCallback(
    async (issueKey: number, userId: number) => {
      if (mode === 'sample') {
        const person = members.find((m) => Number(m.user_id) === Number(userId));
        if (!person) return null;
        setSampleIssues((prev) =>
          prev.map((i) =>
            i.issue_key === issueKey
              ? {
                  ...i,
                  assignees: (i.assignees || []).some((a) => a.user_id === userId)
                    ? i.assignees
                    : [...(i.assignees || []), person],
                }
              : i
          )
        );
        return null;
      }
      if (!client || effectiveTeamId === null) return 'Workspace not ready.';
      try {
        await client.addAssignee(effectiveTeamId, issueKey, userId);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to add assignee.';
      }
    },
    [mode, members, client, effectiveTeamId, invalidateProject]
  );

  const removeAssignee = useCallback(
    async (issueKey: number, userId: number) => {
      if (mode === 'sample') {
        setSampleIssues((prev) =>
          prev.map((i) =>
            i.issue_key === issueKey
              ? { ...i, assignees: (i.assignees || []).filter((a) => a.user_id !== userId) }
              : i
          )
        );
        return null;
      }
      if (!client || effectiveTeamId === null) return 'Workspace not ready.';
      try {
        await client.removeAssignee(effectiveTeamId, issueKey, userId);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to remove assignee.';
      }
    },
    [mode, client, effectiveTeamId, invalidateProject]
  );

  const addIssueComment = useCallback(
    async (issueKey: number, text: string, isPublic: boolean) => {
      if (mode === 'sample') {
        const next: BugasuraComment = {
          comment_id: Date.now(),
          comment: text,
          creator_name: currentUser?.name || 'You',
          created_date: new Date().toISOString(),
          is_public_comment: isPublic ? 1 : 0,
        };
        setSampleComments((prev) => ({ ...prev, [issueKey]: [...(prev[issueKey] || []), next] }));
        return null;
      }
      if (!client || effectiveTeamId === null) return 'Workspace not ready.';
      try {
        await client.addIssueComment(effectiveTeamId, issueKey, text, isPublic);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to post comment.';
      }
    },
    [mode, currentUser, client, effectiveTeamId]
  );

  const updateIssueComment = useCallback(
    async (issueKey: number, commentId: number, text: string) => {
      if (mode === 'sample') {
        setSampleComments((prev) => ({
          ...prev,
          [issueKey]: (prev[issueKey] || []).map((c) =>
            c.comment_id === commentId ? { ...c, comment: text } : c
          ),
        }));
        return null;
      }
      if (!client || effectiveTeamId === null) return 'Workspace not ready.';
      try {
        await client.updateIssueComment(effectiveTeamId, issueKey, commentId, text);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to edit comment.';
      }
    },
    [mode, client, effectiveTeamId]
  );

  const deleteIssueComment = useCallback(
    async (issueKey: number, commentId: number) => {
      if (mode === 'sample') {
        setSampleComments((prev) => ({
          ...prev,
          [issueKey]: (prev[issueKey] || []).filter((c) => c.comment_id !== commentId),
        }));
        return null;
      }
      if (!client || effectiveTeamId === null) return 'Workspace not ready.';
      try {
        await client.deleteIssueComment(effectiveTeamId, issueKey, commentId);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to delete comment.';
      }
    },
    [mode, client, effectiveTeamId]
  );

  const deleteAttachment = useCallback(
    async (issueKey: number, fileName: string) => {
      if (mode === 'sample') {
        setSampleAttachments((prev) => ({
          ...prev,
          [issueKey]: (prev[issueKey] || []).filter((a) => a.file_name !== fileName),
        }));
        return null;
      }
      if (!client || effectiveTeamId === null) return 'Workspace not ready.';
      try {
        await client.deleteAttachment(effectiveTeamId, issueKey, fileName);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to delete attachment.';
      }
    },
    [mode, client, effectiveTeamId]
  );

  const createSprint: WorkspaceContextValue['createSprint'] = useCallback(
    async (input) => {
      if (mode === 'sample') {
        const next: BugasuraSprint = {
          sprint_id: Date.now(),
          ...input,
          project_id: effectiveProjectId || 700,
        };
        setSampleSprints((prev) => [next, ...prev]);
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.createSprint(effectiveTeamId, effectiveProjectId, input);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to create sprint.';
      }
    },
    [mode, effectiveProjectId, client, effectiveTeamId, invalidateProject]
  );

  const updateSprint: WorkspaceContextValue['updateSprint'] = useCallback(
    async (sprintId, patch) => {
      if (mode === 'sample') {
        setSampleSprints((prev) =>
          prev.map((s) => (s.sprint_id === sprintId ? { ...s, ...patch } : s))
        );
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.updateSprint(effectiveTeamId, effectiveProjectId, sprintId, patch);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to update sprint.';
      }
    },
    [mode, client, effectiveTeamId, effectiveProjectId, invalidateProject]
  );

  const fetchRequirementComments = useCallback(
    async (requirementId: number) => {
      if (mode === 'sample') return sampleReqComments[requirementId] || [];
      if (!client || effectiveTeamId === null || effectiveProjectId === null) return [];
      return client
        .listRequirementComments(effectiveTeamId, effectiveProjectId, requirementId)
        .catch(() => []);
    },
    [mode, sampleReqComments, client, effectiveTeamId, effectiveProjectId]
  );

  const createRequirement: WorkspaceContextValue['createRequirement'] = useCallback(
    async (input) => {
      if (mode === 'sample') {
        const next: BugasuraRequirement = {
          requirement_id: Date.now(),
          ...input,
          creator_name: currentUser?.name || 'You',
          last_modified: new Date().toISOString(),
        };
        setSampleReqs((prev) => [next, ...prev]);
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.createRequirement(effectiveTeamId, effectiveProjectId, input);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to create requirement.';
      }
    },
    [mode, currentUser, client, effectiveTeamId, effectiveProjectId, invalidateProject]
  );

  const updateRequirement: WorkspaceContextValue['updateRequirement'] = useCallback(
    async (req, patch) => {
      if (mode === 'sample') {
        setSampleReqs((prev) =>
          prev.map((r) =>
            r.requirement_id === req.requirement_id
              ? { ...r, ...patch, last_modified: new Date().toISOString() }
              : r
          )
        );
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.updateRequirement(
          effectiveTeamId,
          effectiveProjectId,
          req.requirement_id,
          patch
        );
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to update requirement.';
      }
    },
    [mode, client, effectiveTeamId, effectiveProjectId, invalidateProject]
  );

  const deleteRequirement: WorkspaceContextValue['deleteRequirement'] = useCallback(
    async (req) => {
      if (mode === 'sample') {
        setSampleReqs((prev) => prev.filter((r) => r.requirement_id !== req.requirement_id));
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.deleteRequirement(effectiveTeamId, effectiveProjectId, req.requirement_id);
        await invalidateProject();
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to delete requirement.';
      }
    },
    [mode, client, effectiveTeamId, effectiveProjectId, invalidateProject]
  );

  const addRequirementComment: WorkspaceContextValue['addRequirementComment'] = useCallback(
    async (requirementId, comment, parentCommentId) => {
      if (mode === 'sample') {
        const next: BugasuraComment = {
          comment_id: Date.now(),
          comment,
          creator_name: currentUser?.name || 'You',
          created_dt: new Date().toISOString(),
          parent_comment_id: parentCommentId ?? null,
        };
        setSampleReqComments((prev) => ({
          ...prev,
          [requirementId]: [...(prev[requirementId] || []), next],
        }));
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.addRequirementComment(
          effectiveTeamId,
          effectiveProjectId,
          requirementId,
          comment,
          parentCommentId
        );
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to add comment.';
      }
    },
    [mode, currentUser, client, effectiveTeamId, effectiveProjectId]
  );

  const updateRequirementComment: WorkspaceContextValue['updateRequirementComment'] = useCallback(
    async (requirementId, commentId, comment) => {
      if (mode === 'sample') {
        setSampleReqComments((prev) => ({
          ...prev,
          [requirementId]: (prev[requirementId] || []).map((c) =>
            c.comment_id === commentId ? { ...c, comment } : c
          ),
        }));
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.updateRequirementComment(
          effectiveTeamId,
          effectiveProjectId,
          requirementId,
          commentId,
          comment
        );
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to update comment.';
      }
    },
    [mode, client, effectiveTeamId, effectiveProjectId]
  );

  const deleteRequirementComment: WorkspaceContextValue['deleteRequirementComment'] = useCallback(
    async (requirementId, commentId) => {
      if (mode === 'sample') {
        setSampleReqComments((prev) => ({
          ...prev,
          [requirementId]: (prev[requirementId] || []).filter((c) => c.comment_id !== commentId),
        }));
        return null;
      }
      if (!client || effectiveTeamId === null || effectiveProjectId === null) {
        return 'Workspace not ready.';
      }
      try {
        await client.deleteRequirementComment(
          effectiveTeamId,
          effectiveProjectId,
          requirementId,
          commentId
        );
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to delete comment.';
      }
    },
    [mode, client, effectiveTeamId, effectiveProjectId]
  );

  const value: WorkspaceContextValue = {
    booting,
    mode,
    currentUser,
    connecting,
    authError,
    clearAuthError: () => setAuthError(null),
    connectLive,
    startSample,
    disconnect,
    teams,
    activeTeamId: effectiveTeamId,
    selectTeam,
    projects,
    activeProjectId: effectiveProjectId,
    selectProject,
    statuses,
    sprints,
    issues,
    visibleIssues,
    members,
    folders,
    requirements,
    filters,
    setFilters,
    patchFilters,
    loadingProject: mode === 'live' && projectQuery.isPending,
    refreshProject: invalidateProject,
    createIssue,
    updateIssue,
    deleteIssue,
    fetchIssueMeta,
    addAssignee,
    removeAssignee,
    addIssueComment,
    updateIssueComment,
    deleteIssueComment,
    deleteAttachment,
    createSprint,
    updateSprint,
    fetchRequirementComments,
    createRequirement,
    updateRequirement,
    deleteRequirement,
    addRequirementComment,
    updateRequirementComment,
    deleteRequirementComment,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
