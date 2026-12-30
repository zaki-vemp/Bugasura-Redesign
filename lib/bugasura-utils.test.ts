import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommentTree,
  DEFAULT_STATUSES,
  filterAndSortIssues,
  formatAssigneeSummary,
  getAttachmentMediaKind,
  getInitials,
  hasHtmlMarkup,
  isDeletedComment,
  mergeMembers,
  parseRichText,
  parseStatusList,
  sanitizeExternalUrl,
  stripHtmlSafely,
  validateIssueInput,
} from './bugasura-utils';
import type { BugasuraComment, BugasuraIssue, BugasuraUser } from './types';

test('parseStatusList parses JSON string and sorts by order', () => {
  const raw = JSON.stringify([
    { name: 'Fixed', type: 'done', color: '#1ab651', order: 3 },
    { name: 'New', type: 'new', color: '#0C66E4', order: 1 },
    { name: 'In Progress', type: 'in_progress', color: 'javascript:alert(1)', order: 2 },
  ]);
  const statuses = parseStatusList(raw);
  assert.deepEqual(
    statuses.map((s) => s.name),
    ['New', 'In Progress', 'Fixed']
  );
  assert.equal(statuses[1].color, '#626F86');
});

test('parseStatusList falls back on invalid input', () => {
  assert.equal(parseStatusList('not-json'), DEFAULT_STATUSES);
  assert.equal(parseStatusList(null), DEFAULT_STATUSES);
});

test('stripHtmlSafely removes tags, drops script blocks, and decodes entities', () => {
  const input = 'This comment is deleted by <strong>Demo User</strong> &amp; team';
  assert.equal(stripHtmlSafely(input), 'This comment is deleted by Demo User & team');
  assert.equal(stripHtmlSafely('<script>alert(1)</script>Safe'), 'Safe');
  assert.equal(
    stripHtmlSafely('<p><strong>Steps</strong><br>1. Open app<br>2. Click save</p>'),
    'Steps\n1. Open app\n2. Click save'
  );
  assert.equal(stripHtmlSafely('<ul><li>One</li><li>Two</li></ul>'), '• One\n• Two');
});

test('hasHtmlMarkup and parseRichText handle Bugasura HTML safely', () => {
  assert.equal(hasHtmlMarkup('value < 10 and count > 2'), false);
  assert.equal(hasHtmlMarkup('<p><strong>Detailed Description:-</strong> <br>Text</p>'), true);

  const nodes = parseRichText(
    '<p><strong>Detailed Description:-</strong> <br>Body <a href="https://example.com/doc">Doc</a> <a href="javascript:alert(1)">Bad</a><script>evil()</script></p>'
  );
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].type, 'element');
  if (nodes[0].type === 'element') {
    assert.equal(nodes[0].tag, 'p');
    const strong = nodes[0].children.find((c) => c.type === 'element' && c.tag === 'strong');
    assert.ok(strong);
    const br = nodes[0].children.find((c) => c.type === 'br');
    assert.ok(br);
    const links = nodes[0].children.filter((c) => c.type === 'element' && c.tag === 'a');
    assert.equal(links.length, 2);
    if (links[0].type === 'element' && links[1].type === 'element') {
      assert.equal(links[0].href, 'https://example.com/doc');
      assert.equal(links[1].href, undefined);
    }
    assert.equal(
      nodes[0].children.some((c) => c.type === 'text' && c.text.includes('evil')),
      false
    );
  }
});

test('sanitizeExternalUrl blocks dangerous schemes', () => {
  assert.equal(sanitizeExternalUrl('https://bugasura.io/uploads/a.png'), 'https://bugasura.io/uploads/a.png');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>'), null);
  assert.equal(sanitizeExternalUrl('not a url'), null);
});

test('validateIssueInput enforces Bugasura rules', () => {
  assert.equal(validateIssueInput({ summary: 'Fix' }), 'Summary must be at least 5 characters.');
  assert.equal(
    validateIssueInput({ summary: 'Search fails', tags: 'a,b,c,d,e,f' }),
    'You can add up to 5 tags separated by commas.'
  );
  assert.equal(
    validateIssueInput({ summary: 'Search fails', tags: 'a'.repeat(36) }),
    'Each tag must be 35 characters or fewer.'
  );
  assert.equal(
    validateIssueInput({
      summary: 'Search button fails on long input',
      tags: 'UI, Search',
      severity: 'HIGH',
      issueType: 'BUG',
    }),
    null
  );
});

test('filterAndSortIssues filters by sprint, severity, assignee, me, unassigned, and search', () => {
  const currentUser: BugasuraUser = { user_id: 99, email_id: 'a@example.com', name: 'Ava' };
  const sample: BugasuraIssue[] = [
    {
      issue_key: 1,
      issue_id: 'APP-1',
      summary: 'Login button broken',
      description: 'Clicking sign in throws 500',
      status: 'New',
      issue_type: 'BUG',
      tags: 'Auth',
      severity: 'CRITICAL',
      sprint_id: 10,
      project_id: 1,
      assignees: [{ user_id: 7, email_id: 'a@example.com', name: 'Ava' }],
    },
    {
      issue_key: 2,
      issue_id: 'APP-2',
      summary: 'Spacing tweak on header',
      description: 'Header padding slightly off',
      status: 'To Do',
      issue_type: 'IMPROVEMENT',
      tags: 'UI',
      severity: 'LOW',
      sprint_id: 11,
      project_id: 1,
      assignees: [],
    },
  ];

  const bySeverity = filterAndSortIssues(sample, {
    search: '',
    sprintId: 'all',
    severity: 'all',
    issueType: 'all',
    assigneeId: 'all',
    sortBy: 'severity',
  });
  assert.equal(bySeverity[0].issue_id, 'APP-1');

  const bySearch = filterAndSortIssues(sample, {
    search: 'header',
    sprintId: 11,
    severity: 'LOW',
    issueType: 'IMPROVEMENT',
    assigneeId: 'all',
    sortBy: 'issue_id',
  });
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].issue_id, 'APP-2');

  const byAssignee = filterAndSortIssues(sample, {
    search: '',
    sprintId: 'all',
    severity: 'all',
    issueType: 'all',
    assigneeId: 7,
    sortBy: 'issue_id',
  });
  assert.equal(byAssignee.length, 1);
  assert.equal(byAssignee[0].issue_id, 'APP-1');

  const mine = filterAndSortIssues(
    sample,
    {
      search: '',
      sprintId: 'all',
      severity: 'all',
      issueType: 'all',
      assigneeId: 'me',
      sortBy: 'issue_id',
    },
    currentUser
  );
  assert.equal(mine.length, 1);
  assert.equal(mine[0].issue_id, 'APP-1');

  const unassigned = filterAndSortIssues(sample, {
    search: '',
    sprintId: 'all',
    severity: 'all',
    issueType: 'all',
    assigneeId: 'unassigned',
    sortBy: 'issue_id',
  });
  assert.equal(unassigned.length, 1);
  assert.equal(unassigned[0].issue_id, 'APP-2');
});

test('mergeMembers deduplicates by user_id and sorts alphabetically', () => {
  const merged = mergeMembers(
    [{ user_id: 2, name: 'Zara Khan', email_id: 'zara@x.com' }],
    [
      { user_id: 1, name: 'Ben Lee', email_id: 'ben@x.com' },
      { user_id: 2, name: '', email_id: 'zara@x.com' },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].name, 'Ben Lee');
  assert.equal(merged[1].name, 'Zara Khan');
});

test('formatAssigneeSummary handles 0, 1, and multiple assignees', () => {
  assert.equal(formatAssigneeSummary([]), 'Unassigned');
  assert.equal(
    formatAssigneeSummary([{ user_id: 1, name: 'Maya Patel', email_id: 'm@x.com' }]),
    'Maya'
  );
  assert.equal(
    formatAssigneeSummary([
      { user_id: 1, name: 'Maya Patel', email_id: 'm@x.com' },
      { user_id: 2, name: 'Devon Brooks', email_id: 'd@x.com' },
      { user_id: 3, name: 'Rina Sato', email_id: 'r@x.com' },
    ]),
    'Maya +2'
  );
});

test('buildCommentTree nests replies under parent comment and flags deleted comments', () => {
  const comments: BugasuraComment[] = [
    { comment_id: 100, comment: 'Parent note', parent_comment_id: null },
    { comment_id: 101, comment: 'First reply', parent_comment_id: 100 },
    {
      comment_id: 102,
      comment: 'This comment is deleted by <strong>Alex</strong>',
      comment_template: '{"key":"shared.comment_deleted_by","params":{"user":"Alex"}}',
      parent_comment_id: null,
    },
  ];
  const tree = buildCommentTree(comments);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].replies.length, 1);
  assert.equal(tree[0].replies[0].comment_id, 101);
  assert.equal(isDeletedComment(tree[1]), true);
  assert.equal(isDeletedComment(tree[0]), false);
});

test('getInitials handles names and emails', () => {
  assert.equal(getInitials('Syed Zaki'), 'SZ');
  assert.equal(getInitials('', 'maya.patel@example.com'), 'MP');
});

test('getAttachmentMediaKind classifies images, videos, signed URLs, and files', () => {
  assert.equal(
    getAttachmentMediaKind({ name: '0_Screenshot_2026-12-18_195724.JPG', url: 'https://cdn.example.com/file?token=abc' }),
    'image'
  );
  assert.equal(
    getAttachmentMediaKind({ name: 'preview', url: 'https://cdn.example.com/uploads/screen.webp?sig=123#top' }),
    'image'
  );
  assert.equal(
    getAttachmentMediaKind({ name: 'repro-recording.mp4', url: 'https://cdn.example.com/download?id=9' }),
    'video'
  );
  assert.equal(
    getAttachmentMediaKind({ name: 'capture', url: 'https://cdn.example.com/media/flow.webm?exp=999' }),
    'video'
  );
  assert.equal(
    getAttachmentMediaKind({ name: 'clip.MOV', url: '' }),
    'video'
  );
  assert.equal(
    getAttachmentMediaKind({ name: 'report.pdf', url: 'https://cdn.example.com/report.pdf' }),
    'file'
  );
  assert.equal(
    getAttachmentMediaKind({ name: 'notes', url: 'https://cdn.example.com/file' }),
    'file'
  );
});
