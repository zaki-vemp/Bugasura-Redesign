'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bugasuraClient } from '@/lib/bugasura-client';
import {
  nowSqlTimestamp,
  patchCommentInList,
  patchIssueInProjectCache,
  patchRequirementInList,
  patchSprintInProjectCache,
  queryKeys,
  removeAttachmentFromList,
  removeCommentFromList,
  removeIssuesFromProjectCache,
  removeRequirementFromList,
  setIssueAssigneesInProjectCache,
  upsertIssueInProjectCache,
  upsertSprintInProjectCache,
  type ProjectData,
} from '@/lib/query-keys';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraUser,
  SprintStatus,
  WorkspaceMode,
} from '@/lib/types';

interface MutationContext {
  mode: WorkspaceMode | null;
  teamId: number | null;
  projectId: number | null;
  currentUser: BugasuraUser | null;
  projects: BugasuraProject[];
  sprints: BugasuraSprint[];
  members: BugasuraUser[];
  showToast: (message: string) => void;
  setGlobalError: (error: string | null) => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useBugasuraMutations(ctx: MutationContext) {
  const queryClient = useQueryClient();
  const mode = ctx.mode || 'sample';
  const projectKey = queryKeys.project(mode, ctx.teamId, ctx.projectId);
  const requirementsKey = queryKeys.requirements(mode, ctx.teamId, ctx.projectId);

  const createIssueMutation = useMutation({
    mutationFn: async (payload: {
      summary: string;
      description: string;
      status: string;
      severity: string;
      issue_type: string;
      sprint_id: number;
      tags: string;
      assignee_ids?: number[];
      browser_name?: string;
      os_name?: string;
      device_name?: string;
    }) => {
      const { assignee_ids = [], ...issueFields } = payload;
      const uniqueAssigneeIds = Array.from(
        new Set(assignee_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))
      );
      const selectedUsers = ctx.members.filter((m) =>
        uniqueAssigneeIds.includes(Number(m.user_id))
      );

      if (ctx.mode === 'sample') {
        const cached = queryClient.getQueryData<ProjectData>(projectKey);
        const existingIssues = cached?.issues || [];
        const nextKey = Math.max(6000, ...existingIssues.map((i) => i.issue_key)) + 1;
        const prefix =
          ctx.projects.find((p) => p.project_id === ctx.projectId)?.issue_prefix || 'CHK';
        const sprint = ctx.sprints.find((s) => s.sprint_id === issueFields.sprint_id);
        const created: BugasuraIssue = {
          issue_key: nextKey,
          issue_id: `${prefix}-${nextKey - 5860}`,
          summary: issueFields.summary,
          description: issueFields.description,
          status: issueFields.status,
          severity: issueFields.severity,
          issue_type: issueFields.issue_type,
          tags: issueFields.tags,
          sprint_id: issueFields.sprint_id,
          sprint_name: sprint?.sprint_name,
          project_id: ctx.projectId || 2001,
          browser_name: issueFields.browser_name,
          os_name: issueFields.os_name,
          device_name: issueFields.device_name,
          creator_name: ctx.currentUser?.name || 'Maya Patel',
          created_date: nowSqlTimestamp(),
          last_modified_date: nowSqlTimestamp(),
          assignees: selectedUsers,
        };
        queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
          upsertIssueInProjectCache(prev, created)
        );
        queryClient.setQueryData<BugasuraUser[]>(
          queryKeys.issueAssignees('sample', ctx.teamId, created.issue_key),
          selectedUsers
        );
        return { issue: created, sample: true, assignedUsers: selectedUsers, assignWarning: null };
      }

      if (!ctx.teamId) throw new Error('No active team selected.');
      const res = await bugasuraClient.createIssue({ ...issueFields, team_id: ctx.teamId });
      let assignWarning: string | null = null;
      let assignedUsers: BugasuraUser[] = [];

      if (res.issue?.issue_key && uniqueAssigneeIds.length > 0) {
        try {
          await bugasuraClient.addAssignee(ctx.teamId, res.issue.issue_key, uniqueAssigneeIds);
          assignedUsers = selectedUsers;
        } catch (err) {
          assignWarning = `Issue created, but assigning members failed: ${getErrorMessage(err, 'Unknown error.')}`;
        }
      }

      const issueWithAssignees = res.issue
        ? { ...res.issue, assignees: assignedUsers }
        : undefined;

      return {
        issue: issueWithAssignees,
        sample: false,
        assignedUsers,
        assignWarning,
      };
    },
    onSuccess: (res) => {
      if (res.sample && res.issue) {
        ctx.showToast(`Created ${res.issue.issue_id}`);
        return;
      }
      if (res.issue) {
        queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
          upsertIssueInProjectCache(prev, res.issue!)
        );
        if (res.assignedUsers.length > 0 && res.issue.issue_key) {
          queryClient.setQueryData<BugasuraUser[]>(
            queryKeys.issueAssignees('live', ctx.teamId, res.issue.issue_key),
            res.assignedUsers
          );
          void queryClient.invalidateQueries({
            queryKey: queryKeys.issueAssignees('live', ctx.teamId, res.issue.issue_key),
          });
        }
      }
      void queryClient.invalidateQueries({ queryKey: projectKey });
      if (res.assignWarning) {
        ctx.setGlobalError(res.assignWarning);
      } else {
        ctx.showToast('Issue created in Bugasura');
      }
    },
  });

  const updateIssueMutation = useMutation({
    mutationFn: async (vars: { issue: BugasuraIssue; patch: Partial<BugasuraIssue> }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.updateIssue({
        team_id: ctx.teamId,
        sprint_id: vars.patch.sprint_id ?? vars.issue.sprint_id,
        issue_key: vars.issue.issue_key,
        ...vars.patch,
      });
      return vars;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: projectKey });
      const previous = queryClient.getQueryData<ProjectData>(projectKey);
      queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
        patchIssueInProjectCache(prev, vars.issue.issue_key, vars.patch)
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(projectKey, context.previous);
      }
      ctx.setGlobalError(getErrorMessage(err, 'Failed to update issue.'));
    },
    onSuccess: (vars) => {
      if (vars.patch.status && vars.patch.status !== vars.issue.status) {
        ctx.showToast(`Moved ${vars.issue.issue_id} to ${vars.patch.status}`);
      }
    },
    onSettled: () => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: projectKey });
      }
    },
  });

  const deleteIssuesMutation = useMutation({
    mutationFn: async (issueKeys: number[]) => {
      if (ctx.mode === 'sample') return issueKeys;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.deleteIssues(ctx.teamId, issueKeys);
      return issueKeys;
    },
    onMutate: async (issueKeys) => {
      await queryClient.cancelQueries({ queryKey: projectKey });
      const previous = queryClient.getQueryData<ProjectData>(projectKey);
      queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
        removeIssuesFromProjectCache(prev, issueKeys)
      );
      return { previous };
    },
    onError: (_err, _keys, context) => {
      if (context?.previous) {
        queryClient.setQueryData(projectKey, context.previous);
      }
    },
    onSuccess: (issueKeys) => {
      const noun = issueKeys.length === 1 ? 'issue' : 'issues';
      ctx.showToast(
        ctx.mode === 'sample'
          ? `Deleted ${issueKeys.length} ${noun}`
          : `Moved ${issueKeys.length} ${noun} to trash`
      );
    },
    onSettled: () => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: projectKey });
      }
    },
  });

  const addAssigneeMutation = useMutation({
    mutationFn: async (vars: { issueKey: number; userId: number }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.addAssignee(ctx.teamId, vars.issueKey, [vars.userId]);
      return vars;
    },
    onMutate: async (vars) => {
      const assigneeKey = queryKeys.issueAssignees(mode, ctx.teamId, vars.issueKey);
      await queryClient.cancelQueries({ queryKey: assigneeKey });
      const prevAssignees = queryClient.getQueryData<BugasuraUser[]>(assigneeKey);
      const prevProject = queryClient.getQueryData<ProjectData>(projectKey);
      const member = ctx.members.find((m) => Number(m.user_id) === Number(vars.userId));
      if (member) {
        const current =
          prevAssignees ||
          prevProject?.issues.find((i) => Number(i.issue_key) === Number(vars.issueKey))
            ?.assignees ||
          [];
        if (!current.some((a) => Number(a.user_id) === Number(member.user_id))) {
          const next = [...current, member];
          queryClient.setQueryData<BugasuraUser[]>(assigneeKey, next);
          queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
            setIssueAssigneesInProjectCache(prev, vars.issueKey, next)
          );
        }
      }
      return { prevAssignees, prevProject, assigneeKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.prevAssignees !== undefined) {
        queryClient.setQueryData(context.assigneeKey, context.prevAssignees);
      }
      if (context?.prevProject) {
        queryClient.setQueryData(projectKey, context.prevProject);
      }
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.issueAssignees('live', ctx.teamId, vars.issueKey),
        });
        void queryClient.invalidateQueries({ queryKey: projectKey });
      }
    },
  });

  const removeAssigneeMutation = useMutation({
    mutationFn: async (vars: { issueKey: number; userId: number }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.removeAssignee(ctx.teamId, vars.issueKey, [vars.userId]);
      return vars;
    },
    onMutate: async (vars) => {
      const assigneeKey = queryKeys.issueAssignees(mode, ctx.teamId, vars.issueKey);
      await queryClient.cancelQueries({ queryKey: assigneeKey });
      const prevAssignees = queryClient.getQueryData<BugasuraUser[]>(assigneeKey);
      const prevProject = queryClient.getQueryData<ProjectData>(projectKey);
      const current =
        prevAssignees ||
        prevProject?.issues.find((i) => Number(i.issue_key) === Number(vars.issueKey))
          ?.assignees ||
        [];
      const next = current.filter((a) => Number(a.user_id) !== Number(vars.userId));
      queryClient.setQueryData<BugasuraUser[]>(assigneeKey, next);
      queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
        setIssueAssigneesInProjectCache(prev, vars.issueKey, next)
      );
      return { prevAssignees, prevProject, assigneeKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.prevAssignees !== undefined) {
        queryClient.setQueryData(context.assigneeKey, context.prevAssignees);
      }
      if (context?.prevProject) {
        queryClient.setQueryData(projectKey, context.prevProject);
      }
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.issueAssignees('live', ctx.teamId, vars.issueKey),
        });
        void queryClient.invalidateQueries({ queryKey: projectKey });
      }
    },
  });

  const addIssueCommentMutation = useMutation({
    mutationFn: async (vars: { issueKey: number; text: string; isPublic: boolean }) => {
      if (ctx.mode === 'sample') {
        const nextComment: BugasuraComment = {
          comment_id: Date.now(),
          issue_key: vars.issueKey,
          comment: vars.text,
          creator_id: ctx.currentUser?.user_id,
          creator_name: ctx.currentUser?.name || 'Maya Patel',
          created_date: nowSqlTimestamp(),
          is_public_comment: vars.isPublic ? 1 : 0,
          is_system_comment: 0,
        };
        const commentsKey = queryKeys.issueComments('sample', ctx.teamId, vars.issueKey);
        queryClient.setQueryData<BugasuraComment[]>(commentsKey, (prev) => [
          ...(prev || []),
          nextComment,
        ]);
        return vars;
      }
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.addIssueComment({
        team_id: ctx.teamId,
        issue_key: vars.issueKey,
        comment: vars.text,
        is_public_comment: vars.isPublic ? 1 : 0,
      });
      return vars;
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.issueComments('live', ctx.teamId, vars.issueKey),
        });
      }
    },
  });

  const updateIssueCommentMutation = useMutation({
    mutationFn: async (vars: { issueKey: number; commentId: number; text: string }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.updateIssueComment({
        team_id: ctx.teamId,
        comment_id: vars.commentId,
        comment: vars.text,
      });
      return vars;
    },
    onMutate: async (vars) => {
      const commentsKey = queryKeys.issueComments(mode, ctx.teamId, vars.issueKey);
      await queryClient.cancelQueries({ queryKey: commentsKey });
      const previous = queryClient.getQueryData<BugasuraComment[]>(commentsKey);
      queryClient.setQueryData<BugasuraComment[]>(commentsKey, (prev) =>
        patchCommentInList(prev, vars.commentId, { comment: vars.text })
      );
      return { previous, commentsKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.commentsKey, context.previous);
      }
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.issueComments('live', ctx.teamId, vars.issueKey),
        });
      }
    },
  });

  const deleteIssueCommentMutation = useMutation({
    mutationFn: async (vars: { issueKey: number; commentId: number }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.deleteIssueComment({
        team_id: ctx.teamId,
        comment_id: vars.commentId,
      });
      return vars;
    },
    onMutate: async (vars) => {
      const commentsKey = queryKeys.issueComments(mode, ctx.teamId, vars.issueKey);
      await queryClient.cancelQueries({ queryKey: commentsKey });
      const previous = queryClient.getQueryData<BugasuraComment[]>(commentsKey);
      queryClient.setQueryData<BugasuraComment[]>(commentsKey, (prev) =>
        removeCommentFromList(prev, vars.commentId)
      );
      return { previous, commentsKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.commentsKey, context.previous);
      }
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.issueComments('live', ctx.teamId, vars.issueKey),
        });
      }
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: async (vars: { issueKey: number; fileName: string }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.deleteAttachment({
        team_id: ctx.teamId,
        issue_key: vars.issueKey,
        file_name: vars.fileName,
      });
      return vars;
    },
    onMutate: async (vars) => {
      const attachKey = queryKeys.issueAttachments(mode, ctx.teamId, vars.issueKey);
      await queryClient.cancelQueries({ queryKey: attachKey });
      const previous = queryClient.getQueryData<BugasuraAttachment[]>(attachKey);
      queryClient.setQueryData<BugasuraAttachment[]>(attachKey, (prev) =>
        removeAttachmentFromList(prev, vars.fileName)
      );
      return { previous, attachKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.attachKey, context.previous);
      }
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.issueAttachments('live', ctx.teamId, vars.issueKey),
        });
      }
    },
  });

  const createSprintMutation = useMutation({
    mutationFn: async (input: {
      sprint_name: string;
      start_date: string;
      end_date: string;
      sprint_status: SprintStatus;
    }) => {
      if (ctx.mode === 'sample') {
        const next: BugasuraSprint = {
          sprint_id: Date.now(),
          project_id: ctx.projectId || 2001,
          team_id: ctx.teamId || 1001,
          ...input,
        };
        queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
          upsertSprintInProjectCache(prev, next)
        );
        return next;
      }
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      await bugasuraClient.createSprint({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        ...input,
      });
      return null;
    },
    onError: (err) => {
      ctx.setGlobalError(getErrorMessage(err, 'Failed to create sprint.'));
    },
    onSuccess: (created) => {
      if (created) {
        ctx.showToast(`Created ${created.sprint_name}`);
      } else {
        void queryClient.invalidateQueries({ queryKey: projectKey });
        ctx.showToast('Sprint created');
      }
    },
  });

  const updateSprintMutation = useMutation({
    mutationFn: async (vars: {
      sprintId: number;
      input: Partial<
        Pick<BugasuraSprint, 'sprint_name' | 'start_date' | 'end_date' | 'sprint_status'>
      >;
    }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId) throw new Error('No active team.');
      await bugasuraClient.updateSprint({
        team_id: ctx.teamId,
        sprint_id: vars.sprintId,
        ...vars.input,
      });
      return vars;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: projectKey });
      const previous = queryClient.getQueryData<ProjectData>(projectKey);
      queryClient.setQueryData<ProjectData>(projectKey, (prev) =>
        patchSprintInProjectCache(prev, vars.sprintId, vars.input)
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(projectKey, context.previous);
      }
      ctx.setGlobalError(getErrorMessage(err, 'Failed to update sprint.'));
    },
    onSuccess: () => {
      ctx.showToast('Sprint updated');
    },
    onSettled: () => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: projectKey });
      }
    },
  });

  const createRequirementMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      details: string;
      folder_id: number;
      priority: string;
      severity: string;
      tags: string;
    }) => {
      if (ctx.mode === 'sample') {
        const current = queryClient.getQueryData<BugasuraRequirement[]>(requirementsKey) || [];
        const next: BugasuraRequirement = {
          requirement_id: Math.max(7000, ...current.map((r) => r.requirement_id)) + 1,
          app_id: ctx.projectId || 2001,
          source: 'CUSTOM',
          creator_name: ctx.currentUser?.name || 'Maya Patel',
          created_date: nowSqlTimestamp(),
          last_modified: nowSqlTimestamp(),
          ...payload,
        };
        queryClient.setQueryData<BugasuraRequirement[]>(requirementsKey, [next, ...current]);
        return next;
      }
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      await bugasuraClient.createRequirement({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        ...payload,
      });
      return null;
    },
    onSuccess: () => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: requirementsKey });
      }
      ctx.showToast('Requirement created');
    },
  });

  const updateRequirementMutation = useMutation({
    mutationFn: async (vars: { req: BugasuraRequirement; patch: Partial<BugasuraRequirement> }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      await bugasuraClient.updateRequirement({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        requirement_id: vars.req.requirement_id,
        folder_id: vars.patch.folder_id ?? vars.req.folder_id,
        ...vars.patch,
      });
      return vars;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: requirementsKey });
      const previous = queryClient.getQueryData<BugasuraRequirement[]>(requirementsKey);
      queryClient.setQueryData<BugasuraRequirement[]>(requirementsKey, (prev) =>
        patchRequirementInList(prev, vars.req.requirement_id, vars.patch)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(requirementsKey, context.previous);
      }
    },
    onSuccess: () => {
      ctx.showToast('Requirement saved');
    },
    onSettled: () => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: requirementsKey });
      }
    },
  });

  const deleteRequirementMutation = useMutation({
    mutationFn: async (req: BugasuraRequirement) => {
      if (ctx.mode === 'sample') return req;
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      await bugasuraClient.deleteRequirement({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        requirement_id: req.requirement_id,
        folder_id: req.folder_id,
      });
      return req;
    },
    onMutate: async (req) => {
      await queryClient.cancelQueries({ queryKey: requirementsKey });
      const previous = queryClient.getQueryData<BugasuraRequirement[]>(requirementsKey);
      queryClient.setQueryData<BugasuraRequirement[]>(requirementsKey, (prev) =>
        removeRequirementFromList(prev, req.requirement_id)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(requirementsKey, context.previous);
      }
    },
    onSuccess: () => {
      ctx.showToast('Requirement deleted');
    },
    onSettled: () => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: requirementsKey });
      }
    },
  });

  const addReqCommentMutation = useMutation({
    mutationFn: async (vars: {
      requirementId: number;
      comment: string;
      parentCommentId?: number | null;
    }) => {
      if (ctx.mode === 'sample') {
        const next: BugasuraComment = {
          comment_id: Date.now(),
          requirement_id: vars.requirementId,
          comment: vars.comment,
          parent_comment_id: vars.parentCommentId || null,
          creator_id: ctx.currentUser?.user_id,
          creator_name: ctx.currentUser?.name || 'Maya Patel',
          created_dt: nowSqlTimestamp(),
        };
        const rKey = queryKeys.reqComments('sample', ctx.teamId, ctx.projectId, vars.requirementId);
        queryClient.setQueryData<BugasuraComment[]>(rKey, (prev) => [...(prev || []), next]);
        return vars;
      }
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      await bugasuraClient.addRequirementComment({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        requirement_id: vars.requirementId,
        comment: vars.comment,
        parent_comment_id: vars.parentCommentId || undefined,
      });
      return vars;
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.reqComments('live', ctx.teamId, ctx.projectId, vars.requirementId),
        });
      }
    },
  });

  const updateReqCommentMutation = useMutation({
    mutationFn: async (vars: { requirementId: number; commentId: number; comment: string }) => {
      if (ctx.mode === 'sample') return vars;
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      await bugasuraClient.updateRequirementComment({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        requirement_id: vars.requirementId,
        comment_id: vars.commentId,
        comment: vars.comment,
      });
      return vars;
    },
    onMutate: async (vars) => {
      const rKey = queryKeys.reqComments(mode, ctx.teamId, ctx.projectId, vars.requirementId);
      await queryClient.cancelQueries({ queryKey: rKey });
      const previous = queryClient.getQueryData<BugasuraComment[]>(rKey);
      queryClient.setQueryData<BugasuraComment[]>(rKey, (prev) =>
        patchCommentInList(prev, vars.commentId, { comment: vars.comment })
      );
      return { previous, rKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.rKey, context.previous);
      }
    },
    onSuccess: () => {
      ctx.showToast('Comment updated');
    },
    onSettled: (_res, _err, vars) => {
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.reqComments('live', ctx.teamId, ctx.projectId, vars.requirementId),
        });
      }
    },
  });

  const deleteReqCommentMutation = useMutation({
    mutationFn: async (vars: { requirementId: number; commentId: number }) => {
      if (ctx.mode === 'sample') {
        const userName = ctx.currentUser?.name || 'Maya Patel';
        return {
          comment: {
            comment_id: vars.commentId,
            comment: `This comment is deleted by <strong>${userName}</strong>`,
            comment_template: JSON.stringify({
              key: 'shared.comment_deleted_by',
              params: { user: userName },
            }),
            is_deleted: 1,
          } as Partial<BugasuraComment>,
        };
      }
      if (!ctx.teamId || !ctx.projectId) throw new Error('No active project.');
      return bugasuraClient.deleteRequirementComment({
        team_id: ctx.teamId,
        project_id: ctx.projectId,
        requirement_id: vars.requirementId,
        comment_id: vars.commentId,
      });
    },
    onSuccess: (res, vars) => {
      const rKey = queryKeys.reqComments(mode, ctx.teamId, ctx.projectId, vars.requirementId);
      if (res?.comment) {
        queryClient.setQueryData<BugasuraComment[]>(rKey, (prev) =>
          patchCommentInList(prev, vars.commentId, res.comment!)
        );
      }
      if (ctx.mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: rKey });
      }
      ctx.showToast('Comment deleted');
    },
  });

  return {
    createIssue: async (payload: Parameters<typeof createIssueMutation.mutateAsync>[0]) => {
      try {
        await createIssueMutation.mutateAsync(payload);
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not create issue.');
      }
    },
    updateIssue: async (issue: BugasuraIssue, patch: Partial<BugasuraIssue>) => {
      try {
        await updateIssueMutation.mutateAsync({ issue, patch });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to update issue.');
      }
    },
    deleteIssues: async (issueKeys: number[]) => {
      try {
        await deleteIssuesMutation.mutateAsync(issueKeys);
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to delete issues.');
      }
    },
    addAssignee: async (issueKey: number, userId: number) => {
      try {
        await addAssigneeMutation.mutateAsync({ issueKey, userId });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to add assignee.');
      }
    },
    removeAssignee: async (issueKey: number, userId: number) => {
      try {
        await removeAssigneeMutation.mutateAsync({ issueKey, userId });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to remove assignee.');
      }
    },
    addIssueComment: async (issueKey: number, text: string, isPublic: boolean) => {
      try {
        await addIssueCommentMutation.mutateAsync({ issueKey, text, isPublic });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to add comment.');
      }
    },
    updateIssueComment: async (issueKey: number, commentId: number, text: string) => {
      try {
        await updateIssueCommentMutation.mutateAsync({ issueKey, commentId, text });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to update comment.');
      }
    },
    deleteIssueComment: async (issueKey: number, commentId: number) => {
      try {
        await deleteIssueCommentMutation.mutateAsync({ issueKey, commentId });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to delete comment.');
      }
    },
    deleteAttachment: async (issueKey: number, fileName: string) => {
      try {
        await deleteAttachmentMutation.mutateAsync({ issueKey, fileName });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Failed to delete attachment.');
      }
    },
    createSprint: async (input: Parameters<typeof createSprintMutation.mutateAsync>[0]) => {
      try {
        await createSprintMutation.mutateAsync(input);
        return true;
      } catch {
        return false;
      }
    },
    updateSprint: async (
      sprintId: number,
      input: Partial<
        Pick<BugasuraSprint, 'sprint_name' | 'start_date' | 'end_date' | 'sprint_status'>
      >
    ) => {
      try {
        await updateSprintMutation.mutateAsync({ sprintId, input });
        return true;
      } catch {
        return false;
      }
    },
    createRequirement: async (
      payload: Parameters<typeof createRequirementMutation.mutateAsync>[0]
    ) => {
      try {
        await createRequirementMutation.mutateAsync(payload);
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not create requirement.');
      }
    },
    updateRequirement: async (req: BugasuraRequirement, patch: Partial<BugasuraRequirement>) => {
      try {
        await updateRequirementMutation.mutateAsync({ req, patch });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not update requirement.');
      }
    },
    deleteRequirement: async (req: BugasuraRequirement) => {
      try {
        await deleteRequirementMutation.mutateAsync(req);
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not delete requirement.');
      }
    },
    addReqComment: async (
      requirementId: number,
      comment: string,
      parentCommentId?: number | null
    ) => {
      try {
        await addReqCommentMutation.mutateAsync({ requirementId, comment, parentCommentId });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not post comment.');
      }
    },
    updateReqComment: async (requirementId: number, commentId: number, comment: string) => {
      try {
        await updateReqCommentMutation.mutateAsync({ requirementId, commentId, comment });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not update comment.');
      }
    },
    deleteReqComment: async (requirementId: number, commentId: number) => {
      try {
        await deleteReqCommentMutation.mutateAsync({ requirementId, commentId });
        return null;
      } catch (err) {
        return getErrorMessage(err, 'Could not delete comment.');
      }
    },
  };
}
