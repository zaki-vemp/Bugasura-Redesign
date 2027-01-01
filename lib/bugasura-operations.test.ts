import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAssigneesList,
  extractAttachmentsList,
  extractIssueCommentsList,
  extractIssuesList,
  extractProjectsList,
  extractRequirementCommentsList,
  extractRequirementsList,
  extractSprintsList,
  extractTeamsList,
} from './bugasura-operations.ts';
import {
  mergeAssigneesMapIntoIssues,
  preserveAssigneesAcrossIssueSync,
} from './query-keys.ts';
import { resolveAsyncWorkspaceSelection } from './workspace-selection.ts';

test('Bugasura extractors read real REST field names and coerce string IDs to numbers', () => {
  const teams = extractTeamsList({
    team_list: [
      {
        team_id: '42',
        team_name: 'Joined Team',
        standard_status_list: JSON.stringify([{ name: 'Open', color: '#0C66E4', order: 1 }]),
      },
    ],
  });
  assert.equal(teams.length, 1);
  assert.equal(teams[0].team_id, 42);
  assert.equal(teams[0].statuses?.[0]?.name, 'Open');

  const projects = extractProjectsList({
    project_list: [{ project_id: '900', team_id: '42', project_name: 'Mobile App' }],
  });
  assert.equal(projects.length, 1);
  assert.equal(projects[0].project_id, 900);

  const issues = extractIssuesList({
    issue_list: [
      {
        issue_key: '101',
        issue_id: 'MOB-1',
        summary: 'Login crash',
        status: 'Open',
        severity: 'HIGH',
        issue_type: 'BUG',
        sprint_id: '55',
      },
    ],
  });
  assert.equal(issues[0].issue_key, 101);
  assert.equal(issues[0].sprint_id, 55);

  const sprints = extractSprintsList({
    sprintsList: [{ sprint_id: '55', sprint_name: 'Sprint 1', sprint_status: 'ACTIVE' }],
  });
  assert.equal(sprints[0].sprint_id, 55);

  const reqs = extractRequirementsList({
    requirementsList: {
      parents: [{ requirement_id: '7', folder_id: '2', title: 'Auth flow' }],
      others: [{ requirement_id: '8', folder_id: '2', title: 'Rate limit' }],
    },
  });
  assert.deepEqual(
    reqs.map((r) => r.requirement_id),
    [7, 8]
  );

  const comments = extractIssueCommentsList({ comment_list: [{ comment_id: 1, comment: 'Hi' }] });
  assert.equal(comments.length, 1);

  const attachments = extractAttachmentsList({
    issue_attachments: [{ name: 'clip.mp4', url: 'https://cdn.example.com/clip.mp4' }],
  });
  assert.equal(attachments[0].name, 'clip.mp4');

  const assignees = extractAssigneesList({
    issue_assignees: [{ user_id: 9, name: 'Syed Zaki' }],
  });
  assert.equal(assignees[0].name, 'Syed Zaki');

  const reqComments = extractRequirementCommentsList({
    commentsList: [{ comment_id: 3, comment: 'Looks good' }],
  });
  assert.equal(reqComments[0].comment_id, 3);
});

test('resolveAsyncWorkspaceSelection resolves independently and never stalls on 0-project teams', () => {
  const teams = [
    { team_id: 1, team_name: 'Alpha' },
    { team_id: 2, team_name: 'Beta (Joined)' },
  ];

  // While switching to team 2 and projects are loading: teams stay intact, no stale projects leaked
  const loading = resolveAsyncWorkspaceSelection({
    selectedTeamId: 2,
    selectedProjectId: 999,
    teams,
    projects: undefined,
    projectsPending: true,
  });
  assert.equal(loading.teams.length, 2);
  assert.equal(loading.effectiveTeamId, 2);
  assert.equal(loading.effectiveProjectId, null);
  assert.equal(loading.isTeamProjectsLoading, true);

  // When team 2 resolves with 0 projects: must NOT stay stuck loading
  const emptyTeam = resolveAsyncWorkspaceSelection({
    selectedTeamId: 2,
    selectedProjectId: null,
    teams,
    projects: [],
    projectsPending: false,
  });
  assert.equal(emptyTeam.isTeamProjectsLoading, false);
  assert.equal(emptyTeam.effectiveProjectId, null);

  // When team 2 resolves with projects: auto-selects first project cleanly
  const ready = resolveAsyncWorkspaceSelection({
    selectedTeamId: 2,
    selectedProjectId: null,
    teams,
    projects: [{ project_id: 201, project_name: 'Beta Core' }],
    projectsPending: false,
  });
  assert.equal(ready.isTeamProjectsLoading, false);
  assert.equal(ready.effectiveProjectId, 201);
});

test('background assignee hydration merges cleanly and survives WebSocket issue list syncs', () => {
  const issues = [
    {
      issue_key: 10,
      issue_id: 'API-10',
      summary: 'Timeout',
      status: 'Open',
      severity: 'HIGH',
      issue_type: 'BUG',
      sprint_id: 1,
    },
  ];
  const merged = mergeAssigneesMapIntoIssues(issues, {
    10: [{ user_id: 5, name: 'Maya Patel' }],
  });
  assert.equal(merged[0].assignees?.[0]?.name, 'Maya Patel');

  // Fresh WS sync arrives without assignees embedded -> preserved automatically
  const synced = preserveAssigneesAcrossIssueSync(merged, [
    { ...issues[0], summary: 'Timeout (updated)' },
  ]);
  assert.equal(synced[0].summary, 'Timeout (updated)');
  assert.equal(synced[0].assignees?.[0]?.name, 'Maya Patel');
});
