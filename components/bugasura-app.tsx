'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { DEFAULT_STATUSES, filterAndSortIssues } from '@/lib/bugasura-utils';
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
} from '@/lib/types';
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

const CSRF_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'bugasura-board',
};

const INITIAL_FILTERS: IssueFilters = {
  search: '',
  sprintId: 'all',
  severity: 'all',
  issueType: 'all',
  assigneeId: 'all',
  sortBy: 'issue_id',
};

export function BugasuraApp() {
  const [booting, setBooting] = useState(true);
  const [mode, setMode] = useState<WorkspaceMode | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<BugasuraUser | null>(null);
  const [teams, setTeams] = useState<BugasuraTeam[]>([]);
  const [activeTeamId, setActiveTeamId] = useState<number | null>(null);
  const [projects, setProjects] = useState<BugasuraProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);

  const [statuses, setStatuses] = useState<BugasuraStatus[]>(DEFAULT_STATUSES);
  const [sprints, setSprints] = useState<BugasuraSprint[]>([]);
  const [issues, setIssues] = useState<BugasuraIssue[]>([]);
  const [members, setMembers] = useState<BugasuraUser[]>([]);
  const [teamMembers, setTeamMembers] = useState<BugasuraUser[]>([]);
  const [folders, setFolders] = useState<BugasuraFolder[]>([]);
  const [requirements, setRequirements] = useState<BugasuraRequirement[]>([]);

  // Per-entity caches
  const [issueComments, setIssueComments] = useState<Record<number, BugasuraComment[]>>({});
  const [issueAttachments, setIssueAttachments] = useState<Record<number, BugasuraAttachment[]>>({});
  const [issueAssignees, setIssueAssignees] = useState<Record<number, BugasuraUser[]>>({});
  const [reqComments, setReqComments] = useState<Record<number, BugasuraComment[]>>({});
  const [loadingIssueMeta, setLoadingIssueMeta] = useState(false);
  const [loadingReqCommentsFor, setLoadingReqCommentsFor] = useState<number | null>(null);

  const [loadingBoard, setLoadingBoard] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('board');
  const [filters, setFilters] = useState<IssueFilters>(INITIAL_FILTERS);
  const [selectedIssueKey, setSelectedIssueKey] = useState<number | null>(null);
  const [createIssueDefaults, setCreateIssueDefaults] = useState<{
    open: boolean;
    status?: string;
  }>({ open: false });

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  const enterSampleMode = useCallback(() => {
    setMode('sample');
    setCurrentUser(SAMPLE_CURRENT_USER);
    setTeams(SAMPLE_TEAMS);
    setActiveTeamId(SAMPLE_TEAMS[0].team_id);
    setProjects(SAMPLE_PROJECTS);
    setActiveProjectId(SAMPLE_PROJECTS[0].project_id);
    setStatuses(DEFAULT_STATUSES);
    setSprints(SAMPLE_SPRINTS);
    setIssues(SAMPLE_ISSUES);
    setMembers(SAMPLE_USERS);
    setTeamMembers(SAMPLE_USERS);
    setFolders(SAMPLE_FOLDERS);
    setRequirements(SAMPLE_REQUIREMENTS);
    setIssueComments(SAMPLE_ISSUE_COMMENTS);
    setIssueAttachments(SAMPLE_ATTACHMENTS);
    setIssueAssignees(
      Object.fromEntries(SAMPLE_ISSUES.map((i) => [i.issue_key, i.assignees || []]))
    );
    setReqComments(SAMPLE_REQUIREMENT_COMMENTS);
    setFilters(INITIAL_FILTERS);
    setActiveView('board');
    setGlobalError(null);
    setAuthError(null);
  }, []);

  const loadLiveProjectData = useCallback(async (teamId: number, projectId: number) => {
    setLoadingBoard(true);
    setGlobalError(null);
    try {
      const [projRes, reqRes] = await Promise.all([
        fetch(`/api/bugasura/project?team_id=${teamId}&project_id=${projectId}`),
        fetch(`/api/bugasura/requirements?team_id=${teamId}&project_id=${projectId}`),
      ]);
      const projJson = (await projRes.json().catch(() => ({}))) as {
        error?: string;
        statuses?: BugasuraStatus[];
        sprints?: BugasuraSprint[];
        issues?: BugasuraIssue[];
        members?: BugasuraUser[];
        teamMembers?: BugasuraUser[];
        folders?: BugasuraFolder[];
      };

      if (!projRes.ok) {
        setGlobalError(projJson.error || 'Could not load project data from Bugasura.');
        return;
      }

      setStatuses(projJson.statuses?.length ? projJson.statuses : DEFAULT_STATUSES);
      setSprints(projJson.sprints || []);
      const loadedIssues = projJson.issues || [];
      setIssues(loadedIssues);
      setIssueAssignees(
        Object.fromEntries(loadedIssues.map((i) => [i.issue_key, i.assignees || []]))
      );
      setMembers(projJson.members || []);
      setTeamMembers(projJson.teamMembers || []);
      setFolders(projJson.folders || []);

      if (reqRes.ok) {
        const reqJson = (await reqRes.json().catch(() => ({}))) as {
          requirements?: BugasuraRequirement[];
        };
        setRequirements(reqJson.requirements || []);
      } else {
        setRequirements([]);
      }
    } catch {
      setGlobalError('Network error while loading Bugasura project.');
    } finally {
      setLoadingBoard(false);
    }
  }, []);

  const loadLiveWorkspace = useCallback(
    async (preferredTeamId?: number) => {
      const query = preferredTeamId ? `?team_id=${preferredTeamId}` : '';
      const res = await fetch(`/api/bugasura/workspace${query}`);
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        teams?: BugasuraTeam[];
        activeTeamId?: number | null;
        projects?: BugasuraProject[];
      };
      if (!res.ok) {
        setGlobalError(json.error || 'Failed to load Bugasura teams.');
        return;
      }
      const nextTeams = json.teams || [];
      const nextProjects = json.projects || [];
      setTeams(nextTeams);
      setActiveTeamId(json.activeTeamId || nextTeams[0]?.team_id || null);
      setProjects(nextProjects);
      const nextProjectId = nextProjects[0]?.project_id || null;
      setActiveProjectId(nextProjectId);

      if (json.activeTeamId && nextProjectId) {
        await loadLiveProjectData(json.activeTeamId, nextProjectId);
      } else {
        setIssues([]);
        setSprints([]);
        setRequirements([]);
      }
    },
    [loadLiveProjectData]
  );

  // Initial session check or ?autostart=1 sample preview
  useEffect(() => {
    let active = true;
    const init = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        if (active) {
          enterSampleMode();
          setBooting(false);
        }
        return;
      }

      try {
        const res = await fetch('/api/auth/session');
        const json = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean;
          user?: BugasuraUser;
        };
        if (active && json.authenticated && json.user) {
          setCurrentUser(json.user);
          setMode('live');
          await loadLiveWorkspace();
        }
      } catch {
        // Stay on ConnectScreen
      } finally {
        if (active) setBooting(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [enterSampleMode, loadLiveWorkspace]);

  const handleConnect = async (scheme: AuthScheme, token: string) => {
    setConnecting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ scheme, token }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        user?: BugasuraUser;
        error?: string;
      };
      if (!res.ok || !json.authenticated || !json.user) {
        setAuthError(json.error || 'Could not authenticate with Bugasura.');
        return;
      }
      setCurrentUser(json.user);
      setMode('live');
      setFilters(INITIAL_FILTERS);
      setActiveView('board');
      await loadLiveWorkspace();
    } catch {
      setAuthError('Unable to reach server. Please try again.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (mode === 'live') {
      await fetch('/api/auth/session', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
      }).catch(() => null);
    }
    setMode(null);
    setCurrentUser(null);
    setTeams([]);
    setProjects([]);
    setIssues([]);
    setSprints([]);
    setRequirements([]);
    setSelectedIssueKey(null);
    setGlobalError(null);
  };

  const handleSelectTeam = async (teamId: number) => {
    setActiveTeamId(teamId);
    if (mode === 'live') {
      await loadLiveWorkspace(teamId);
    }
  };

  const handleSelectProject = async (projectId: number) => {
    setActiveProjectId(projectId);
    setFilters(INITIAL_FILTERS);
    if (mode === 'live' && activeTeamId) {
      await loadLiveProjectData(activeTeamId, projectId);
    } else if (mode === 'sample') {
      setIssues(SAMPLE_ISSUES.map((i) => ({ ...i, project_id: projectId })));
      setSprints(SAMPLE_SPRINTS.map((s) => ({ ...s, project_id: projectId })));
    }
  };

  const loadIssueMeta = useCallback(
    async (issueKey: number) => {
      if (mode !== 'live' || !activeTeamId) return;
      setLoadingIssueMeta(true);
      try {
        const [commentsRes, attachRes, assigneesRes] = await Promise.all([
          fetch(`/api/bugasura/comments?team_id=${activeTeamId}&issue_key=${issueKey}&user_only=0`),
          fetch(`/api/bugasura/attachments?team_id=${activeTeamId}&issue_key=${issueKey}`),
          fetch(`/api/bugasura/assignees?team_id=${activeTeamId}&issue_key=${issueKey}`),
        ]);
        if (commentsRes.ok) {
          const data = (await commentsRes.json()) as { comments?: BugasuraComment[] };
          setIssueComments((prev) => ({ ...prev, [issueKey]: data.comments || [] }));
        }
        if (attachRes.ok) {
          const data = (await attachRes.json()) as { attachments?: BugasuraAttachment[] };
          setIssueAttachments((prev) => ({ ...prev, [issueKey]: data.attachments || [] }));
        }
        if (assigneesRes.ok) {
          const data = (await assigneesRes.json()) as { assignees?: BugasuraUser[] };
          const list = data.assignees || [];
          setIssueAssignees((prev) => ({ ...prev, [issueKey]: list }));
          setIssues((prev) =>
            prev.map((i) => (i.issue_key === issueKey ? { ...i, assignees: list } : i))
          );
        }
      } finally {
        setLoadingIssueMeta(false);
      }
    },
    [mode, activeTeamId]
  );

  const handleSelectIssue = (issue: BugasuraIssue) => {
    setSelectedIssueKey(issue.issue_key);
    if (mode === 'live') {
      loadIssueMeta(issue.issue_key);
    }
  };

  const handleCreateIssue = async (payload: {
    summary: string;
    description: string;
    status: string;
    severity: string;
    issue_type: string;
    sprint_id: number;
    tags: string;
    browser_name?: string;
    os_name?: string;
    device_name?: string;
  }): Promise<string | null> => {
    if (mode === 'sample') {
      const nextKey = Math.max(6000, ...issues.map((i) => i.issue_key)) + 1;
      const prefix =
        projects.find((p) => p.project_id === activeProjectId)?.issue_prefix || 'CHK';
      const sprint = sprints.find((s) => s.sprint_id === payload.sprint_id);
      const created: BugasuraIssue = {
        issue_key: nextKey,
        issue_id: `${prefix}-${nextKey - 5860}`,
        summary: payload.summary,
        description: payload.description,
        status: payload.status,
        severity: payload.severity,
        issue_type: payload.issue_type,
        tags: payload.tags,
        sprint_id: payload.sprint_id,
        sprint_name: sprint?.sprint_name,
        project_id: activeProjectId || 2001,
        browser_name: payload.browser_name,
        os_name: payload.os_name,
        device_name: payload.device_name,
        creator_name: currentUser?.name || 'Maya Patel',
        created_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
        last_modified_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
        assignees: [],
      };
      setIssues((prev) => [created, ...prev]);
      showToast(`Created ${created.issue_id}`);
      return null;
    }

    if (!activeTeamId) return 'No active team selected.';
    const res = await fetch('/api/bugasura/issues', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({ ...payload, team_id: activeTeamId }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      issue?: BugasuraIssue;
    };
    if (!res.ok) return json.error || 'Could not create issue.';
    if (json.issue) {
      setIssues((prev) => [json.issue!, ...prev]);
    } else if (activeProjectId) {
      await loadLiveProjectData(activeTeamId, activeProjectId);
    }
    showToast('Issue created in Bugasura');
    return null;
  };

  const handleUpdateIssue = async (
    issue: BugasuraIssue,
    patch: Partial<BugasuraIssue>
  ): Promise<string | null> => {
    const previous = issues;
    const sprintName =
      patch.sprint_id !== undefined
        ? sprints.find((s) => s.sprint_id === patch.sprint_id)?.sprint_name
        : issue.sprint_name;

    setIssues((prev) =>
      prev.map((item) =>
        item.issue_key === issue.issue_key
          ? {
              ...item,
              ...patch,
              sprint_name: sprintName,
              last_modified_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
            }
          : item
      )
    );

    if (mode === 'sample') {
      if (patch.status && patch.status !== issue.status) {
        showToast(`Moved ${issue.issue_id} to ${patch.status}`);
      }
      return null;
    }

    if (!activeTeamId) return 'No active team.';
    const res = await fetch('/api/bugasura/issues', {
      method: 'PATCH',
      headers: CSRF_HEADERS,
      body: JSON.stringify({
        team_id: activeTeamId,
        sprint_id: patch.sprint_id ?? issue.sprint_id,
        issue_key: issue.issue_key,
        ...patch,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setIssues(previous);
      setGlobalError(json.error || 'Failed to update issue.');
      return json.error || 'Failed to update issue.';
    }
    if (patch.status && patch.status !== issue.status) {
      showToast(`Moved ${issue.issue_id} to ${patch.status}`);
    }
    return null;
  };

  const handleDeleteIssues = async (issueKeys: number[]): Promise<string | null> => {
    if (mode === 'sample') {
      setIssues((prev) => prev.filter((i) => !issueKeys.includes(i.issue_key)));
      showToast(`Deleted ${issueKeys.length} ${issueKeys.length === 1 ? 'issue' : 'issues'}`);
      return null;
    }
    if (!activeTeamId) return 'No active team.';
    const res = await fetch('/api/bugasura/issues', {
      method: 'DELETE',
      headers: CSRF_HEADERS,
      body: JSON.stringify({ team_id: activeTeamId, issue_keys: issueKeys }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return json.error || 'Failed to delete issues.';
    setIssues((prev) => prev.filter((i) => !issueKeys.includes(i.issue_key)));
    showToast(`Moved ${issueKeys.length} ${issueKeys.length === 1 ? 'issue' : 'issues'} to trash`);
    return null;
  };

  const handleAddAssignee = async (issueKey: number, userId: number): Promise<string | null> => {
    const member = members.find((m) => Number(m.user_id) === Number(userId));
    if (mode === 'live' && activeTeamId) {
      const res = await fetch('/api/bugasura/assignees', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: activeTeamId, issue_key: issueKey, user_ids: [userId] }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        return j.error || 'Failed to add assignee.';
      }
    }
    if (member) {
      const next = [...(issueAssignees[issueKey] || []), member];
      setIssueAssignees((prev) => ({ ...prev, [issueKey]: next }));
      setIssues((prev) =>
        prev.map((i) => (i.issue_key === issueKey ? { ...i, assignees: next } : i))
      );
    }
    return null;
  };

  const handleRemoveAssignee = async (issueKey: number, userId: number): Promise<string | null> => {
    if (mode === 'live' && activeTeamId) {
      const res = await fetch('/api/bugasura/assignees', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: activeTeamId, issue_key: issueKey, user_ids: [userId] }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        return j.error || 'Failed to remove assignee.';
      }
    }
    const next = (issueAssignees[issueKey] || []).filter(
      (a) => Number(a.user_id) !== Number(userId)
    );
    setIssueAssignees((prev) => ({ ...prev, [issueKey]: next }));
    setIssues((prev) =>
      prev.map((i) => (i.issue_key === issueKey ? { ...i, assignees: next } : i))
    );
    return null;
  };

  const handleAddIssueComment = async (
    issueKey: number,
    text: string,
    isPublic: boolean
  ): Promise<string | null> => {
    if (mode === 'sample') {
      const nextComment: BugasuraComment = {
        comment_id: Date.now(),
        issue_key: issueKey,
        comment: text,
        creator_id: currentUser?.user_id,
        creator_name: currentUser?.name || 'Maya Patel',
        created_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
        is_public_comment: isPublic ? 1 : 0,
        is_system_comment: 0,
      };
      setIssueComments((prev) => ({
        ...prev,
        [issueKey]: [...(prev[issueKey] || []), nextComment],
      }));
      return null;
    }
    if (!activeTeamId) return 'No active team.';
    const res = await fetch('/api/bugasura/comments', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({
        team_id: activeTeamId,
        issue_key: issueKey,
        comment: text,
        is_public_comment: isPublic ? 1 : 0,
      }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return j.error || 'Failed to add comment.';
    await loadIssueMeta(issueKey);
    return null;
  };

  const handleUpdateIssueComment = async (
    issueKey: number,
    commentId: number,
    text: string
  ): Promise<string | null> => {
    if (mode === 'live' && activeTeamId) {
      const res = await fetch('/api/bugasura/comments', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: activeTeamId, comment_id: commentId, comment: text }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        return j.error || 'Failed to update comment.';
      }
    }
    setIssueComments((prev) => ({
      ...prev,
      [issueKey]: (prev[issueKey] || []).map((c) =>
        c.comment_id === commentId ? { ...c, comment: text } : c
      ),
    }));
    return null;
  };

  const handleDeleteIssueComment = async (
    issueKey: number,
    commentId: number
  ): Promise<string | null> => {
    if (mode === 'live' && activeTeamId) {
      const res = await fetch('/api/bugasura/comments', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: activeTeamId, comment_id: commentId }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        return j.error || 'Failed to delete comment.';
      }
    }
    setIssueComments((prev) => ({
      ...prev,
      [issueKey]: (prev[issueKey] || []).filter((c) => c.comment_id !== commentId),
    }));
    return null;
  };

  const handleDeleteAttachment = async (
    issueKey: number,
    fileName: string
  ): Promise<string | null> => {
    if (mode === 'live' && activeTeamId) {
      const res = await fetch('/api/bugasura/attachments', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: activeTeamId, issue_key: issueKey, file_name: fileName }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        return j.error || 'Failed to delete attachment.';
      }
    }
    setIssueAttachments((prev) => ({
      ...prev,
      [issueKey]: (prev[issueKey] || []).filter((a) => a.name !== fileName),
    }));
    return null;
  };

  const handleCreateSprint = async (input: {
    sprint_name: string;
    start_date: string;
    end_date: string;
    sprint_status: SprintStatus;
  }): Promise<boolean> => {
    if (mode === 'sample') {
      const next: BugasuraSprint = {
        sprint_id: Date.now(),
        project_id: activeProjectId || 2001,
        team_id: activeTeamId || 1001,
        ...input,
      };
      setSprints((prev) => [next, ...prev]);
      showToast(`Created ${next.sprint_name}`);
      return true;
    }
    if (!activeTeamId || !activeProjectId) return false;
    const res = await fetch('/api/bugasura/sprints', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({ team_id: activeTeamId, project_id: activeProjectId, ...input }),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setGlobalError(j.error || 'Failed to create sprint.');
      return false;
    }
    await loadLiveProjectData(activeTeamId, activeProjectId);
    showToast('Sprint created');
    return true;
  };

  const handleUpdateSprint = async (
    sprintId: number,
    input: Partial<Pick<BugasuraSprint, 'sprint_name' | 'start_date' | 'end_date' | 'sprint_status'>>
  ): Promise<boolean> => {
    if (mode === 'live' && activeTeamId) {
      const res = await fetch('/api/bugasura/sprints', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: activeTeamId, sprint_id: sprintId, ...input }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setGlobalError(j.error || 'Failed to update sprint.');
        return false;
      }
    }
    setSprints((prev) =>
      prev.map((s) => (s.sprint_id === sprintId ? { ...s, ...input } : s))
    );
    showToast('Sprint updated');
    return true;
  };

  const loadRequirementComments = useCallback(
    async (requirementId: number) => {
      if (mode !== 'live' || !activeTeamId || !activeProjectId) return;
      setLoadingReqCommentsFor(requirementId);
      try {
        const res = await fetch(
          `/api/bugasura/requirement-comments?team_id=${activeTeamId}&project_id=${activeProjectId}&requirement_id=${requirementId}`
        );
        if (res.ok) {
          const data = (await res.json()) as { comments?: BugasuraComment[] };
          setReqComments((prev) => ({ ...prev, [requirementId]: data.comments || [] }));
        }
      } finally {
        setLoadingReqCommentsFor(null);
      }
    },
    [mode, activeTeamId, activeProjectId]
  );

  const handleCreateRequirement = async (payload: {
    title: string;
    details: string;
    folder_id: number;
    priority: string;
    severity: string;
    tags: string;
  }): Promise<string | null> => {
    if (mode === 'sample') {
      const next: BugasuraRequirement = {
        requirement_id: Math.max(7000, ...requirements.map((r) => r.requirement_id)) + 1,
        app_id: activeProjectId || 2001,
        source: 'CUSTOM',
        creator_name: currentUser?.name || 'Maya Patel',
        created_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
        last_modified: new Date().toISOString().slice(0, 19).replace('T', ' '),
        ...payload,
      };
      setRequirements((prev) => [next, ...prev]);
      showToast('Requirement created');
      return null;
    }
    if (!activeTeamId || !activeProjectId) return 'No active project.';
    const res = await fetch('/api/bugasura/requirements', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({ team_id: activeTeamId, project_id: activeProjectId, ...payload }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return j.error || 'Could not create requirement.';
    await loadLiveProjectData(activeTeamId, activeProjectId);
    showToast('Requirement created');
    return null;
  };

  const handleUpdateRequirement = async (
    req: BugasuraRequirement,
    patch: Partial<BugasuraRequirement>
  ): Promise<string | null> => {
    if (mode === 'live' && activeTeamId && activeProjectId) {
      const res = await fetch('/api/bugasura/requirements', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify({
          team_id: activeTeamId,
          project_id: activeProjectId,
          requirement_id: req.requirement_id,
          folder_id: patch.folder_id ?? req.folder_id,
          ...patch,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return j.error || 'Could not update requirement.';
    }
    setRequirements((prev) =>
      prev.map((item) =>
        item.requirement_id === req.requirement_id
          ? { ...item, ...patch, last_modified: new Date().toISOString().slice(0, 19).replace('T', ' ') }
          : item
      )
    );
    showToast('Requirement saved');
    return null;
  };

  const handleDeleteRequirement = async (req: BugasuraRequirement): Promise<string | null> => {
    if (mode === 'live' && activeTeamId && activeProjectId) {
      const res = await fetch('/api/bugasura/requirements', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify({
          team_id: activeTeamId,
          project_id: activeProjectId,
          requirement_id: req.requirement_id,
          folder_id: req.folder_id,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return j.error || 'Could not delete requirement.';
    }
    setRequirements((prev) => prev.filter((item) => item.requirement_id !== req.requirement_id));
    showToast('Requirement deleted');
    return null;
  };

  const handleAddReqComment = async (
    requirementId: number,
    comment: string,
    parentCommentId?: number | null
  ): Promise<string | null> => {
    if (mode === 'sample') {
      const next: BugasuraComment = {
        comment_id: Date.now(),
        requirement_id: requirementId,
        comment,
        parent_comment_id: parentCommentId || null,
        creator_id: currentUser?.user_id,
        creator_name: currentUser?.name || 'Maya Patel',
        created_dt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      setReqComments((prev) => ({
        ...prev,
        [requirementId]: [...(prev[requirementId] || []), next],
      }));
      return null;
    }
    if (!activeTeamId || !activeProjectId) return 'No active project.';
    const res = await fetch('/api/bugasura/requirement-comments', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({
        team_id: activeTeamId,
        project_id: activeProjectId,
        requirement_id: requirementId,
        comment,
        parent_comment_id: parentCommentId || undefined,
      }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return j.error || 'Could not post comment.';
    await loadRequirementComments(requirementId);
    return null;
  };

  const handleUpdateReqComment = async (
    requirementId: number,
    commentId: number,
    comment: string
  ): Promise<string | null> => {
    if (mode === 'live' && activeTeamId && activeProjectId) {
      const res = await fetch('/api/bugasura/requirement-comments', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify({
          team_id: activeTeamId,
          project_id: activeProjectId,
          requirement_id: requirementId,
          comment_id: commentId,
          comment,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return j.error || 'Could not update comment.';
    }
    setReqComments((prev) => ({
      ...prev,
      [requirementId]: (prev[requirementId] || []).map((c) =>
        c.comment_id === commentId ? { ...c, comment } : c
      ),
    }));
    showToast('Comment updated');
    return null;
  };

  const handleDeleteReqComment = async (
    requirementId: number,
    commentId: number
  ): Promise<string | null> => {
    if (mode === 'live' && activeTeamId && activeProjectId) {
      const res = await fetch('/api/bugasura/requirement-comments', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify({
          team_id: activeTeamId,
          project_id: activeProjectId,
          requirement_id: requirementId,
          comment_id: commentId,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        comment?: BugasuraComment;
      };
      if (!res.ok) return j.error || 'Could not delete comment.';
      if (j.comment) {
        setReqComments((prev) => ({
          ...prev,
          [requirementId]: (prev[requirementId] || []).map((c) =>
            c.comment_id === commentId ? j.comment! : c
          ),
        }));
        showToast('Comment deleted');
        return null;
      }
      await loadRequirementComments(requirementId);
      showToast('Comment deleted');
      return null;
    }

    const userName = currentUser?.name || 'Maya Patel';
    setReqComments((prev) => ({
      ...prev,
      [requirementId]: (prev[requirementId] || []).map((c) =>
        c.comment_id === commentId
          ? {
              ...c,
              comment: `This comment is deleted by <strong>${userName}</strong>`,
              comment_template: JSON.stringify({
                key: 'shared.comment_deleted_by',
                params: { user: userName },
              }),
              is_deleted: 1,
            }
          : c
      ),
    }));
    showToast('Comment deleted');
    return null;
  };

  const visibleIssues = useMemo(
    () => filterAndSortIssues(issues, filters, currentUser),
    [issues, filters, currentUser]
  );

  const selectedIssue =
    selectedIssueKey !== null
      ? issues.find((i) => Number(i.issue_key) === Number(selectedIssueKey)) || null
      : null;

  const activeTeam = teams.find((t) => t.team_id === activeTeamId);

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
        onStartSample={enterSampleMode}
        connecting={connecting}
        error={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  return (
    <WorkspaceShell
      mode={mode}
      currentUser={currentUser}
      teams={teams}
      activeTeamId={activeTeamId}
      onSelectTeam={handleSelectTeam}
      projects={projects}
      activeProjectId={activeProjectId}
      onSelectProject={handleSelectProject}
      activeView={activeView}
      onSelectView={setActiveView}
      globalSearch={filters.search}
      onGlobalSearchChange={(val) => setFilters((prev) => ({ ...prev, search: val }))}
      onOpenCreateIssue={() => setCreateIssueDefaults({ open: true })}
      onDisconnect={handleDisconnect}
      issueCount={issues.length}
      sprintCount={sprints.length}
      requirementCount={requirements.length}
    >
      {globalError ? (
        <div className="px-4 lg:px-6 pt-3 shrink-0">
          <InlineErrorBanner message={globalError} onDismiss={() => setGlobalError(null)} />
        </div>
      ) : null}

      {activeView === 'board' || activeView === 'list' ? (
        <BoardToolbar
          filters={filters}
          onChange={setFilters}
          sprints={sprints}
          members={members}
          allIssues={issues}
          currentUser={currentUser}
          totalCount={issues.length}
          visibleCount={visibleIssues.length}
          loading={loadingBoard}
          onRefresh={() => {
            if (mode === 'live' && activeTeamId && activeProjectId) {
              loadLiveProjectData(activeTeamId, activeProjectId);
            } else {
              showToast('Workspace refreshed');
            }
          }}
        />
      ) : null}

      {activeView === 'board' ? (
        <KanbanBoard
          statuses={statuses}
          issues={visibleIssues}
          loading={loadingBoard}
          onSelectIssue={handleSelectIssue}
          onMoveIssue={(issue, nextStatus) => handleUpdateIssue(issue, { status: nextStatus })}
          onCreateInStatus={(statusName) =>
            setCreateIssueDefaults({ open: true, status: statusName })
          }
        />
      ) : null}

      {activeView === 'list' ? (
        <IssuesListView
          statuses={statuses}
          issues={visibleIssues}
          sortBy={filters.sortBy}
          onSortChange={(sortBy) => setFilters((prev) => ({ ...prev, sortBy }))}
          onSelectIssue={handleSelectIssue}
          onMoveIssue={(issue, nextStatus) => handleUpdateIssue(issue, { status: nextStatus })}
          onBulkDelete={async (keys) => {
            await handleDeleteIssues(keys);
          }}
          onCreateIssue={() => setCreateIssueDefaults({ open: true })}
        />
      ) : null}

      {activeView === 'sprints' ? (
        <SprintsView
          sprints={sprints}
          issues={issues}
          onCreateSprint={handleCreateSprint}
          onUpdateSprint={handleUpdateSprint}
          onOpenSprintOnBoard={(sprintId) => {
            setFilters((prev) => ({ ...prev, sprintId }));
            setActiveView('board');
          }}
        />
      ) : null}

      {activeView === 'requirements' ? (
        <RequirementsView
          requirements={requirements}
          folders={folders}
          commentsByReq={reqComments}
          loadingCommentsFor={loadingReqCommentsFor}
          onLoadComments={loadRequirementComments}
          onCreateRequirement={handleCreateRequirement}
          onUpdateRequirement={handleUpdateRequirement}
          onDeleteRequirement={handleDeleteRequirement}
          onAddComment={handleAddReqComment}
          onUpdateComment={handleUpdateReqComment}
          onDeleteComment={handleDeleteReqComment}
        />
      ) : null}

      {activeView === 'team' ? (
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
          comments={issueComments[selectedIssue.issue_key] || []}
          attachments={issueAttachments[selectedIssue.issue_key] || []}
          assignees={issueAssignees[selectedIssue.issue_key] || selectedIssue.assignees || []}
          loadingMeta={loadingIssueMeta}
          onClose={() => setSelectedIssueKey(null)}
          onUpdateIssue={handleUpdateIssue}
          onDeleteIssue={(key) => handleDeleteIssues([key])}
          onAddAssignee={handleAddAssignee}
          onRemoveAssignee={handleRemoveAssignee}
          onAddComment={handleAddIssueComment}
          onUpdateComment={handleUpdateIssueComment}
          onDeleteComment={handleDeleteIssueComment}
          onDeleteAttachment={handleDeleteAttachment}
        />
      ) : null}

      {createIssueDefaults.open ? (
        <CreateIssueModal
          statuses={statuses}
          sprints={sprints}
          defaultStatus={createIssueDefaults.status}
          defaultSprintId={filters.sprintId !== 'all' ? filters.sprintId : undefined}
          onClose={() => setCreateIssueDefaults({ open: false })}
          onSubmit={handleCreateIssue}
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
