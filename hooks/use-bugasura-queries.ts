'use client';

import { useCallback, useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { bugasuraClient } from '@/lib/bugasura-client';
import {
  queryKeys,
  setIssueAssigneesInProjectCache,
  SYNC_INTERVALS,
  type ProjectData,
  type SessionData,
  type WorkspaceData,
} from '@/lib/query-keys';
import { wsClient } from '@/lib/ws-client';
import { DEFAULT_STATUSES } from '@/lib/bugasura-utils';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraRequirement,
  BugasuraUser,
  WorkspaceMode,
} from '@/lib/types';

/**
 * Manages the live authenticated /ws WebSocket connection, room subscriptions,
 * and pushes server-side Bugasura updates directly into the TanStack Query cache.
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

  // Connect / disconnect lifecycle + incoming server push sync handler
  useEffect(() => {
    if (mode !== 'live') {
      wsClient.disconnect();
      return;
    }

    const offStatus = wsClient.onStatus((state) => {
      setWsConnected(state === 'open');
    });

    const offSync = wsClient.onSync((channel, data) => {
      if (channel.scope === 'project' && data && typeof data === 'object') {
        queryClient.setQueryData<ProjectData>(
          queryKeys.project('live', channel.teamId, channel.projectId),
          data as ProjectData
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
          queryClient.setQueryData<ProjectData>(
            queryKeys.project('live', channel.teamId, channel.projectId),
            (prev) => setIssueAssigneesInProjectCache(prev, channel.issueKey, snapshot.assignees!)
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

  // Project & requirements room subscriptions
  useEffect(() => {
    if (mode !== 'live' || !teamId || !projectId) return;
    const unsubProject = wsClient.subscribe({ scope: 'project', teamId, projectId });
    const unsubReqs = wsClient.subscribe({ scope: 'requirements', teamId, projectId });
    return () => {
      unsubProject();
      unsubReqs();
    };
  }, [mode, teamId, projectId]);

  // Open issue detail room subscription
  useEffect(() => {
    if (mode !== 'live' || !teamId || !projectId || issueKey === null) return;
    return wsClient.subscribe({ scope: 'issue_meta', teamId, projectId, issueKey });
  }, [mode, teamId, projectId, issueKey]);

  // Selected requirement comments room subscription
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

export function useWorkspaceQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<WorkspaceData>({
    queryKey: queryKeys.workspace(mode || 'sample', teamId),
    queryFn: () => {
      if (isLive) {
        return bugasuraClient.getWorkspace(teamId);
      }
      const cached = queryClient.getQueryData<WorkspaceData>(
        queryKeys.workspace('sample', teamId)
      );
      return (
        cached || {
          teams: [],
          activeTeamId: teamId,
          projects: [],
        }
      );
    },
    enabled: Boolean(mode),
    placeholderData: keepPreviousData,
    staleTime: isLive ? 30_000 : Infinity,
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.workspaceMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

const EMPTY_PROJECT: ProjectData = {
  statuses: DEFAULT_STATUSES,
  sprints: [],
  issues: [],
  members: [],
  teamMembers: [],
  folders: [],
};

export function useProjectQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  wsConnected = false
) {
  const queryClient = useQueryClient();
  const isLive = mode === 'live';

  return useQuery<ProjectData>({
    queryKey: queryKeys.project(mode || 'sample', teamId, projectId),
    queryFn: () => {
      if (isLive && teamId && projectId) {
        return bugasuraClient.getProject(teamId, projectId);
      }
      return (
        queryClient.getQueryData<ProjectData>(queryKeys.project('sample', teamId, projectId)) ||
        EMPTY_PROJECT
      );
    },
    enabled: Boolean(mode && teamId && projectId),
    placeholderData: keepPreviousData,
    staleTime: isLive ? (wsConnected ? 30_000 : 10_000) : Infinity,
    // Disable client polling when live WebSocket push is active
    refetchInterval: isLive && !wsConnected ? SYNC_INTERVALS.projectMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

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
    placeholderData: keepPreviousData,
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
          queryClient.setQueryData<ProjectData>(
            queryKeys.project('live', teamId, projectId),
            (prev) => setIssueAssigneesInProjectCache(prev, issueKey, list)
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
