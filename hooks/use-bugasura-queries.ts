'use client';

import { useCallback } from 'react';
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
import { DEFAULT_STATUSES } from '@/lib/bugasura-utils';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraRequirement,
  BugasuraUser,
  WorkspaceMode,
} from '@/lib/types';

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

export function useWorkspaceQuery(mode: WorkspaceMode | null, teamId: number | null) {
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
    refetchInterval: isLive ? SYNC_INTERVALS.workspaceMs : false,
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
  projectId: number | null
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
    staleTime: isLive ? 10_000 : Infinity,
    refetchInterval: isLive ? SYNC_INTERVALS.projectMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

export function useRequirementsQuery(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null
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
    staleTime: isLive ? 10_000 : Infinity,
    refetchInterval: isLive ? SYNC_INTERVALS.requirementsMs : false,
    refetchOnWindowFocus: isLive ? 'always' : false,
  });
}

export function useIssueMetaQueries(
  mode: WorkspaceMode | null,
  teamId: number | null,
  projectId: number | null,
  issueKey: number | null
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
    staleTime: isLive ? 4_000 : Infinity,
    refetchInterval: isLive && enabled ? SYNC_INTERVALS.activeDetailMs : false,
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
    staleTime: isLive ? 4_000 : Infinity,
    refetchInterval: isLive && enabled ? SYNC_INTERVALS.activeDetailMs : false,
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
    staleTime: isLive ? 4_000 : Infinity,
    refetchInterval: isLive && enabled ? SYNC_INTERVALS.activeDetailMs : false,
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
  requirementId: number | null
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
    staleTime: isLive ? 4_000 : Infinity,
    refetchInterval: isLive && enabled ? SYNC_INTERVALS.activeDetailMs : false,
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
