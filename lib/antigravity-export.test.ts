import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAntigravityCliCommand,
  buildAntigravityDeepLink,
  buildAntigravityJsonPayload,
  buildAntigravityMarkdown,
  buildTaskFileName,
  DEFAULT_EXPORT_OPTIONS,
  suggestBranchName,
  type AntigravityProjectConfig,
} from './antigravity-export';
import { SAMPLE_ATTACHMENTS, SAMPLE_ISSUE_COMMENTS, SAMPLE_ISSUES, SAMPLE_USERS } from './sample-data';

test('suggestBranchName derives clean fix/feat slugs', () => {
  assert.equal(
    suggestBranchName({
      issue_key: 6001,
      issue_id: 'CHK-142',
      issue_type: 'BUG',
      summary: 'Promo code input rejects lowercase codes on submit',
    }),
    'fix/chk-142-promo-code-input-rejects-lowercase-c'
  );
  assert.equal(
    suggestBranchName({
      issue_key: 6005,
      issue_id: 'CHK-146',
      issue_type: 'NEW FEATURE',
      summary: 'Add saved billing address selector',
    }),
    'feat/chk-146-add-saved-billing-address-selector'
  );
});

test('buildAntigravityDeepLink formats local POSIX, Windows, and remote SSH URIs', () => {
  const localUnix: AntigravityProjectConfig = {
    mode: 'local',
    localPath: '/Users/zaki/My Projects/checkout-web',
    remoteType: 'ssh',
    remoteHost: '',
    remotePath: '',
    remoteRepoUrl: '',
    branchName: 'fix/chk-142',
  };
  assert.equal(
    buildAntigravityDeepLink(localUnix),
    'antigravity://file/Users/zaki/My%20Projects/checkout-web'
  );

  const localWin: AntigravityProjectConfig = {
    ...localUnix,
    localPath: 'C:\\Users\\zaki\\checkout',
  };
  assert.equal(buildAntigravityDeepLink(localWin), 'antigravity://file/C%3A/Users/zaki/checkout');

  const remoteSsh: AntigravityProjectConfig = {
    ...localUnix,
    mode: 'remote',
    remoteType: 'ssh',
    remoteHost: 'dev@staging.acme.io',
    remotePath: '/srv/apps/checkout',
  };
  assert.equal(
    buildAntigravityDeepLink(remoteSsh),
    'antigravity://vscode-remote/ssh-remote+dev%40staging.acme.io/srv/apps/checkout'
  );

  const remoteGit: AntigravityProjectConfig = {
    ...remoteSsh,
    remoteType: 'git',
    remoteRepoUrl: 'https://github.com/acme/checkout.git',
  };
  assert.equal(buildAntigravityDeepLink(remoteGit), null);
});

test('buildAntigravityCliCommand builds safe shell commands for local, SSH, and Git remote', () => {
  const localCfg: AntigravityProjectConfig = {
    mode: 'local',
    localPath: '/Users/zaki/my app',
    remoteType: 'ssh',
    remoteHost: '',
    remotePath: '',
    remoteRepoUrl: '',
    branchName: 'fix/chk-142',
  };
  const localCmd = buildAntigravityCliCommand(localCfg, 'chk-142-antigravity.md');
  assert.match(localCmd, /^antigravity '\/Users\/zaki\/my app'/);
  assert.match(localCmd, /checkout -B fix\/chk-142/);

  const sshCmd = buildAntigravityCliCommand(
    {
      ...localCfg,
      mode: 'remote',
      remoteType: 'ssh',
      remoteHost: 'dev@prod-box',
      remotePath: '/srv/checkout',
    },
    'chk-142-antigravity.md'
  );
  assert.equal(sshCmd, 'antigravity --remote ssh-remote+dev@prod-box /srv/checkout');

  const gitCmd = buildAntigravityCliCommand(
    {
      ...localCfg,
      mode: 'remote',
      remoteType: 'git',
      remoteRepoUrl: 'https://github.com/acme/checkout-web.git',
      branchName: 'fix/chk-142',
    },
    'chk-142-antigravity.md'
  );
  assert.match(gitCmd, /^git clone https:\/\/github\.com\/acme\/checkout-web\.git && cd checkout-web/);
  assert.match(gitCmd, /antigravity \./);
});

test('buildAntigravityMarkdown and JSON payload include assignees, target project, and strip HTML', () => {
  const issue = {
    ...SAMPLE_ISSUES[0],
    description: '<p><strong>Steps:</strong><br>1. Enter <em>save20</em></p>',
  };
  const config: AntigravityProjectConfig = {
    mode: 'local',
    localPath: '/Users/zaki/checkout',
    remoteType: 'ssh',
    remoteHost: '',
    remotePath: '',
    remoteRepoUrl: '',
    branchName: 'fix/chk-142',
  };
  const md = buildAntigravityMarkdown({
    issue,
    assignees: [SAMPLE_USERS[1]],
    comments: SAMPLE_ISSUE_COMMENTS[6001],
    attachments: SAMPLE_ATTACHMENTS[6002],
    teamName: 'Acme Engineering',
    projectName: 'Checkout Web App',
    projectPrefix: 'CHK',
    config,
    options: DEFAULT_EXPORT_OPTIONS,
  });

  assert.match(md, /# \[CHK-142\] Promo code input rejects lowercase codes on submit/);
  assert.match(md, /Devon Brooks <devon\.brooks@acme\.dev>/);
  assert.match(md, /\/Users\/zaki\/checkout/);
  assert.doesNotMatch(md, /<strong>/);
  assert.match(md, /Steps:/);
  assert.match(md, /apple-pay-timeout-trace\.png/);
  assert.match(md, /Reproduced on staging/);
  // System comments must be excluded
  assert.doesNotMatch(md, /changed severity from MEDIUM to HIGH/);

  const json = buildAntigravityJsonPayload({
    issue,
    assignees: [SAMPLE_USERS[1]],
    comments: SAMPLE_ISSUE_COMMENTS[6001],
    attachments: SAMPLE_ATTACHMENTS[6002],
    teamName: 'Acme Engineering',
    projectName: 'Checkout Web App',
    projectPrefix: 'CHK',
    config,
    options: DEFAULT_EXPORT_OPTIONS,
  });
  assert.equal(json.schema, 'antigravity.task.v1');
  assert.equal(buildTaskFileName(issue, 'md'), 'chk-142-antigravity.md');
  assert.equal(buildTaskFileName(issue, 'json'), 'chk-142-antigravity.json');
});
