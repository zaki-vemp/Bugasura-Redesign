import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
  shouldRetryQuery,
  upsertIssueInProjectCache,
  type ProjectData,
} from './query-keys';
import type { BugasuraIssue, BugasuraRequirement } from './types';

function makeProject(): ProjectData {
  return {
    statuses: [{ name: 'New', type: 'new', color: '#0C66E4', order: 1 }],
    sprints: [
      {
        sprint_id: 10,
        sprint_name: 'Sprint 10',
        project_id: 1,
        team_id: 1,
        sprint_status: 'IN PROGRESS',
      },
      {
        sprint_id: 11,
        sprint_name: 'Sprint 11',
        project_id: 1,
        team_id: 1,
        sprint_status: 'SCHEDULED',
      },
    ],
    issues: [
      {
        issue_key: 101,
        issue_id: 'APP-101',
        summary: 'First issue',
        description: '',
        status: 'New',
        issue_type: 'BUG',
        tags: '',
        severity: 'HIGH',
        sprint_id: 10,
        sprint_name: 'Sprint 10',
        project_id: 1,
        assignees: [],
      },
    ],
    members: [],
    teamMembers: [],
    folders: [],
  };
}

test('queryKeys scopes cache entries by mode to prevent live/sample collisions', () => {
  assert.notDeepEqual(queryKeys.project('live', 1, 2), queryKeys.project('sample', 1, 2));
  assert.deepEqual(queryKeys.issueAssignees('live', 5, 99), [
    'bugasura',
    'live',
    'issue-assignees',
    5,
    99,
  ]);
});

test('project cache updaters upsert, patch sprint name, update assignees, and remove issues', () => {
  const base = makeProject();
  const extra: BugasuraIssue = {
    issue_key: 102,
    issue_id: 'APP-102',
    summary: 'Second issue',
    description: '',
    status: 'New',
    issue_type: 'BUG',
    tags: '',
    severity: 'LOW',
    sprint_id: 10,
    project_id: 1,
    assignees: [],
  };

  const withExtra = upsertIssueInProjectCache(base, extra);
  assert.equal(withExtra?.issues.length, 2);
  assert.equal(withExtra?.issues[0].issue_key, 102);

  const patched = patchIssueInProjectCache(withExtra, 101, { sprint_id: 11, status: 'Fixed' });
  const moved = patched?.issues.find((i) => i.issue_key === 101);
  assert.equal(moved?.status, 'Fixed');
  assert.equal(moved?.sprint_name, 'Sprint 11');

  const assigned = setIssueAssigneesInProjectCache(patched, 101, [
    { user_id: 7, name: 'Maya', email_id: 'm@example.com' },
  ]);
  assert.equal(assigned?.issues.find((i) => i.issue_key === 101)?.assignees?.length, 1);

  const sprintUpdated = patchSprintInProjectCache(assigned, 11, { sprint_status: 'IN PROGRESS' });
  assert.equal(
    sprintUpdated?.sprints.find((s) => s.sprint_id === 11)?.sprint_status,
    'IN PROGRESS'
  );

  const removed = removeIssuesFromProjectCache(sprintUpdated, [101]);
  assert.deepEqual(
    removed?.issues.map((i) => i.issue_key),
    [102]
  );
});

test('comment, attachment, and requirement cache updaters mutate immutably', () => {
  const comments = [
    { comment_id: 1, comment: 'Hello' },
    { comment_id: 2, comment: 'World' },
  ];
  assert.equal(patchCommentInList(comments, 1, { comment: 'Updated' })[0].comment, 'Updated');
  assert.equal(comments[0].comment, 'Hello');
  assert.equal(removeCommentFromList(comments, 2).length, 1);

  const attachments = [
    { name: 'a.png', url: 'https://example.com/a.png' },
    { name: 'b.png', url: 'https://example.com/b.png' },
  ];
  assert.deepEqual(
    removeAttachmentFromList(attachments, 'a.png').map((a) => a.name),
    ['b.png']
  );

  const reqs: BugasuraRequirement[] = [
    {
      requirement_id: 50,
      app_id: 1,
      folder_id: 1,
      title: 'Auth',
      details: 'SSO',
      priority: 'P1',
      tags: '',
    },
  ];
  assert.equal(patchRequirementInList(reqs, 50, { priority: 'P0' })[0].priority, 'P0');
  assert.equal(removeRequirementFromList(reqs, 50).length, 0);
});

test('shouldRetryQuery skips client errors and retries transient failures up to twice', () => {
  assert.equal(shouldRetryQuery(0, { status: 401 }), false);
  assert.equal(shouldRetryQuery(0, { status: 403 }), false);
  assert.equal(shouldRetryQuery(0, { status: 400 }), false);
  assert.equal(shouldRetryQuery(0, { status: 404 }), false);
  assert.equal(shouldRetryQuery(0, { status: 502 }), true);
  assert.equal(shouldRetryQuery(1, new Error('Network failed')), true);
  assert.equal(shouldRetryQuery(2, { status: 503 }), false);
});
