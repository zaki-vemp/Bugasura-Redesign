'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bugasuraClient } from '@/lib/bugasura-client';
import {
  preserveAssigneesAcrossIssueSync,
  queryKeys,
  setIssueAssigneesInList,
  SYNC_INTERVALS,
  type MembersData,
  type SessionData,
} from '@/lib/query-keys';
import { wsClient } from '@/lib/ws-client';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraTeam,
  BugasuraUser,
  WorkspaceMode,
} from '@/lib/types';

/**
 * Manages the live authenticated /ws WebSocket connection, independent per-resource
 * room subscriptions, and pushes server-side Bugasura updates directly into the
 * TanStack Query cache without blocking sibling resources.
 */
export function useWebSocketSync(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  issueKey: number | null,
  requirementId: number | null
): boolean {
  const queryClient = useQueryClient();
  const [wsConnected, setWsConnected] = useState(false);

  useEffect(() => {
    if (mode !== 'live') {
      wsClient.disconnect();
      return;
    }

    const offStatus = wsClient.onStatus((state) => {
      setWsConnected(state === 'open');
    });

    const offSync = wsClient.onSync((channel, data) => {
      if (channel.scope === 'issues' && Array.isArray(data)) {
        queryClient.setQueryData<BugasuraIssue[]>(
          queryKeys.issues('live', channel.teamId, channel.projectId),
          (prev) => preserveAssigneesAcrossIssueSync(prev, data as BugasuraIssue[])
        );
        return;
      }

      if (channel.scope === 'sprints' && Array.isArray(data)) {
        queryClient.setQueryData<BugasuraSprint[]>(
          queryKeys.sprints('live', channel.teamId, channel.projectId),
          data as BugasuraSprint[]
        );
        return;
      }

      if (channel.scope === 'members' && data && typeof data === 'object') {
        queryClient.setQueryData<MembersData>(
          queryKeys.members('live', channel.teamId, channel.projectId),
          data as MembersData
        );
        return;
      }

      if (channel.scope === 'requirements' && Array.isArray(data)) {
        queryClient.setQueryData<BugasuraRequirement[]>(
          queryKeys.requirements('live', channel.teamId, channel.projectId),
          data as BugasuraRequirement[]
        );
        return;
      }

      if (channel.scope === 'issue_meta' && data && typeof data === 'object') {
        const snapshot = data as {
          comments?: BugasuraComment[];
          attachments?: BugasuraAttachment[];
          assignees?: BugasuraUser[];
        };
        if (Array.isArray(snapshot.comments)) {
          queryClient.setQueryData<BugasuraComment[]>(
            queryKeys.issueComments('live', channel.teamId, channel.issueKey),
            snapshot.comments
          );
        }
        if (Array.isArray(snapshot.attachments)) {
          queryClient.setQueryData<BugasuraAttachment[]>(
            queryKeys.issueAttachments('live', channel.teamId, channel.issueKey),
            snapshot.attachments
          );
        }
        if (Array.isArray(snapshot.assignees)) {
          queryClient.setQueryData<BugasuraUser[]>(
            queryKeys.issueAssignees('live', channel.teamId, channel.issueKey),
            snapshot.assignees
          );
          queryClient.setQueryData<BugasuraIssue[]>(
            queryKeys.issues('live', channel.teamId, channel.projectId),
            (prev) => setIssueAssigneesInList(prev, channel.issueKey, snapshot.assignees!)
          );
        }
        return;
      }

      if (channel.scope === 'req_comments' && Array.isArray(data)) {
        queryClient.setQueryData<BugasuraComment[]>(
          queryKeys.reqComments(
            'live',
            channel.teamId,
            channel.projectId,
            channel.requirementId
          ),
          data as BugasuraComment[]
        );
      }
    });

    wsClient.connect();

    return () => {
      offStatus();
      offSync();
    };
  }, [mode, queryClient]);

  // Independent project-level room subscriptions (issues, sprints, members, requirements sync separately)
  useEffect(() => {
    if (mode !== 'live' || !teamId || !projectId) return;
    const unsubIssues = wsClient.subscribe({ scope: 'issues', teamId, projectId });
    const unsubSprints = wsClient.subscribe({ scope: 'sprints', teamId, projectId });
    const unsubMembers = wsClient.subscribe({ scope: 'members', teamId, projectId });
    const unsubReqs = wsClient.subscribe({ scope: 'requirements', teamId, projectId });
    return () => {
      unsubIssues();
      unsubSprints();
      unsubMembers();
      unsubReqs();
    };
  }, [mode, teamId, projectId]);

  useEffect(() => {
    if (mode !== 'live' || !teamId || !projectId || issueKey === null) return;
    return wsClient.subscribe({ scope: 'issue_meta', teamId, projectId, issueKey });
  }, [mode, teamId, projectId, issueKey]);

  useEffect(() => {
    if (mode !== 'live' || !teamId || !projectId || !requirementId) return;
    return wsClient.subscribe({ scope: 'req_comments', teamId, projectId, requirementId });
  }, [mode, teamId, projectId, requirementId]);

  return mode === 'live' && wsConnected;
}

export function useSessionQuery(enabled: boolean) {
  return useQuery<SessionData>({
    queryKey: queryKeys.session(),
    queryFn: () => bugasuraClient.getSession(),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

/** Independent query for user's teams — never re-fetches when switching teams or projects. */
export function useTeamsQuery(mode: WorkspaceMode | null, wsConnected = false) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<BugasuraTeam[]>({
    queryKey: queryKeys.teams(mode || 'sample'),
    queryFn: () => {
      if (isLive) return bugasuraClient.getTeams();
      return queryClient.getQueryData<BugasuraTeam[]>(queryKeys.teams('sample')) || [];
    },
    enabled: Boolean(mode),
    staleTime: isLive ? 60_000 : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.teamsMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

/** Independent query for projects of the active team — loads immediately on team switch. */
export function useProjectsQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<BugasuraProject[]>({
    queryKey: queryKeys.projects(mode || 'sample', teamId),
    queryFn: () => {
      if (isLive && teamId) return bugasuraClient.getProjects(teamId);
      return queryClient.getQueryData<BugasuraProject[]>(queryKeys.projects('sample', teamId)) || [];
    },
    enabled: Boolean(mode && teamId),
    staleTime: isLive ? 30_000 : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.projectsMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

/** Independent query for issues of the active project — never blocked by sprints, members, folders, or assignees. */
export function useIssuesQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<BugasuraIssue[]>({
    queryKey: queryKeys.issues(mode || 'sample', teamId, projectId),
    queryFn: () => {
      if (isLive && teamId && projectId) {
        return bugasuraClient.getIssues(teamId, projectId);
      }
      return (
        queryClient.getQueryData<BugasuraIssue[]>(
          queryKeys.issues('sample', teamId, projectId)
        ) || []
      );
    },
    enabled: Boolean(mode && teamId && projectId),
    staleTime: isLive ? (wsConnected ? 30_000 : 10_000) : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.issuesMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

/**
 * Non-blocking background hydration for issue assignees in live mode.
 * Runs asynchronously after issues render so Board and List appear immediately.
 */
export function useProjectAssigneesQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  issues: BugasuraIssue[]
) {
  const missingKeys = useMemo(
    () =>
      issues
        .filter((i) => !Array.isArray(i.assignees) || i.assignees.length === 0)
        .map((i) => Number(i.issue_key))
        .filter((k) => Number.isInteger(k) && k > 0)
        .slice(0, 60),
    [issues]
  );

  const signature = useMemo(() => missingKeys.join(','), [missingKeys]);

  return useQuery<Record<number, BugasuraUser[]>>({
    queryKey: queryKeys.projectAssignees(mode || 'sample', teamId, projectId, signature),
    queryFn: () => {
      if (mode !== 'live' || !teamId || missingKeys.length === 0) {
        return Promise.resolve({});
      }
      return bugasuraClient.getProjectAssignees(teamId, missingKeys);
    },
    enabled: mode === 'live' && Boolean(teamId && projectId && missingKeys.length > 0),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Independent query for sprints of the active project. */
export function useSprintsQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<BugasuraSprint[]>({
    queryKey: queryKeys.sprints(mode || 'sample', teamId, projectId),
    queryFn: () => {
      if (isLive && teamId && projectId) {
        return bugasuraClient.getSprints(teamId, projectId);
      }
      return (
        queryClient.getQueryData<BugasuraSprint[]>(
          queryKeys.sprints('sample', teamId, projectId)
        ) || []
      );
    },
    enabled: Boolean(mode && teamId && projectId),
    staleTime: isLive ? (wsConnected ? 30_000 : 15_000) : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.sprintsMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

const EMPTY_MEMBERS: MembersData = { members: [], teamMembers: [] };

/** Independent query for team & project members. */
export function useMembersQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<MembersData>({
    queryKey: queryKeys.members(mode || 'sample', teamId, projectId),
    queryFn: () => {
      if (isLive && teamId && projectId) {
        return bugasuraClient.getMembers(teamId, projectId);
      }
      return (
        queryClient.getQueryData<MembersData>(
          queryKeys.members('sample', teamId, projectId)
        ) || EMPTY_MEMBERS
      );
    },
    enabled: Boolean(mode && teamId && projectId),
    staleTime: isLive ? 60_000 : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.membersMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

/** Independent query for project folders (used in Requirements). */
export function useFoldersQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<BugasuraFolder[]>({
    queryKey: queryKeys.folders(mode || 'sample', teamId, projectId),
    queryFn: () => {
      if (isLive && teamId && projectId) {
        return bugasuraClient.getFolders(teamId, projectId);
      }
      return (
        queryClient.getQueryData<BugasuraFolder[]>(
          queryKeys.folders('sample', teamId, projectId)
        ) || []
      );
    },
    enabled: Boolean(mode && teamId && projectId),
    staleTime: isLive ? 60_000 : Infinity,
    refetchOnWindowFocus: false,
  });
}

/** Independent query for requirements of the active project. */
export function useRequirementsQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<BugasuraRequirement[]>({
    queryKey: queryKeys.requirements(mode || 'sample', teamId, projectId),
    queryFn: () => {
      if (isLive && teamId && projectId) {
        return bugasuraClient.getRequirements(teamId, projectId);
      }
      return (
        queryClient.getQueryData<BugasuraRequirement[]>(
          queryKeys.requirements('sample', teamId, projectId)
        ) || []
      );
    },
    enabled: Boolean(mode && teamId && projectId),
    staleTime: isLive ? (wsConnected ? 30_000 : 10_000) : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.requirementsMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

export function useIssueMetaQueries(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  issueKey: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';
  const enabled = Boolean(mode && teamId && issueKey !== null);
  const safeKey = issueKey ?? 0;

  const commentsQuery = useQuery<BugasuraComment[]>({
    queryKey: queryKeys.issueComments(mode || 'sample', teamId, safeKey),
    queryFn: () => {
      if (isLive && teamId && issueKey !== null) {
        return bugasuraClient.getIssueComments(teamId, issueKey);
      }
      return (
        queryClient.getQueryData<BugasuraComment[]>(
          queryKeys.issueComments('sample', teamId, safeKey)
        ) || []
      );
    },
    enabled,
    staleTime: isLive ? (wsConnected ? 30_000 : 4_000) : Infinity,
    refetchInterval: isLive && enabled && !wsConnected ? SYNC_INTERVALS.activeDetailMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });

  const attachmentsQuery = useQuery<BugasuraAttachment[]>({
    queryKey: queryKeys.issueAttachments(mode || 'sample', teamId, safeKey),
    queryFn: () => {
      if (isLive && teamId && issueKey !== null) {
        return bugasuraClient.getIssueAttachments(teamId, issueKey);
      }
      return (
        queryClient.getQueryData<BugasuraAttachment[]>(
          queryKeys.issueAttachments('sample', teamId, safeKey)
        ) || []
      );
    },
    enabled,
    staleTime: isLive ? (wsConnected ? 30_000 : 4_000) : Infinity,
    refetchInterval: isLive && enabled && !wsConnected ? SYNC_INTERVALS.activeDetailMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });

  const assigneesQuery = useQuery<BugasuraUser[]>({
    queryKey: queryKeys.issueAssignees(mode || 'sample', teamId, safeKey),
    queryFn: async () => {
      if (isLive && teamId && issueKey !== null) {
        const list = await bugasuraClient.getIssueAssignees(teamId, issueKey);
        if (projectId) {
          queryClient.setQueryData<BugasuraIssue[]>(
            queryKeys.issues('live', teamId, projectId),
            (prev) => setIssueAssigneesInList(prev, issueKey, list)
          );
        }
        return list;
      }
      return (
        queryClient.getQueryData<BugasuraUser[]>(
          queryKeys.issueAssignees('sample', teamId, safeKey)
        ) || []
      );
    },
    enabled,
    staleTime: isLive ? (wsConnected ? 30_000 : 4_000) : Infinity,
    refetchInterval: isLive && enabled && !wsConnected ? SYNC_INTERVALS.activeDetailMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });

  return {
    comments: commentsQuery.data || [],
    attachments: attachmentsQuery.data || [],
    assignees: assigneesQuery.data,
    loadingMeta:
      commentsQuery.isPending || attachmentsQuery.isPending || assigneesQuery.isPending,
  };
}

export function useRequirementCommentsQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  requirementId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';
  const enabled = Boolean(mode && teamId && projectId && requirementId);
  const safeReqId = requirementId ?? 0;

  return useQuery<BugasuraComment[]>({
    queryKey: queryKeys.reqComments(mode || 'sample', teamId, projectId, safeReqId),
    queryFn: () => {
      if (isLive && teamId && projectId && requirementId) {
        return bugasuraClient.getRequirementComments(teamId, projectId, requirementId);
      }
      return (
        queryClient.getQueryData<BugasuraComment[]>(
          queryKeys.reqComments('sample', teamId, projectId, safeReqId)
        ) || []
      );
    },
    enabled,
    staleTime: isLive ? (wsConnected ? 30_000 : 4_000) : Infinity,
    refetchInterval: isLive && enabled && !wsConnected ? SYNC_INTERVALS.activeDetailMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

/**
 * Prefetches issue comments, attachments, and assignees on card/row hover so
 * opening the detail modal renders instantaneously from cache.
 */
export function usePrefetchIssueMeta(mode: WorkspaceMode | null, teamId: number | null) {
  const queryClient = useQueryClient();

  return useCallback(
    (issueKey: number) => {
      if (mode !== 'live' || !teamId) return;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.issueComments('live', teamId, issueKey),
        queryFn: () => bugasuraClient.getIssueComments(teamId, issueKey),
        staleTime: 15_000,
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.issueAttachments('live', teamId, issueKey),
        queryFn: () => bugasuraClient.getIssueAttachments(teamId, issueKey),
        staleTime: 15_000,
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.issueAssignees('live', teamId, issueKey),
        queryFn: () => bugasuraClient.getIssueAssignees(teamId, issueKey),
        staleTime: 15_000,
      });
    },
    [mode, teamId, queryClient]
  );
}
