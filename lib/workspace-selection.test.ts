import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveWorkspaceSelection } from './workspace-selection';
import {
  SAMPLE_PROJECT_BUNDLES,
  SAMPLE_PROJECTS_BY_TEAM,
  SAMPLE_TEAMS,
} from './sample-data';

test('resolveWorkspaceSelection prevents leaking old team projects while a new team loads', () => {
  const staleWorkspace = {
    teams: SAMPLE_TEAMS,
    activeTeamId: 1001,
    projects: SAMPLE_PROJECTS_BY_TEAM[1001],
  };

  // User just switched to team 1002 while workspaceData still holds team 1001
  const pending = resolveWorkspaceSelection({
    selectedTeamId: 1002,
    selectedProjectId: null,
    workspaceData: staleWorkspace,
    cachedTeams: SAMPLE_TEAMS,
  });

  assert.equal(pending.effectiveTeamId, 1002);
  assert.equal(pending.isTeamProjectsLoading, true);
  assert.deepEqual(pending.projects, []);
  assert.equal(pending.effectiveProjectId, null);
  assert.equal(pending.teams.length, 2);

  // Once team 1002 data arrives, projects and default project resolve immediately
  const resolved = resolveWorkspaceSelection({
    selectedTeamId: 1002,
    selectedProjectId: null,
    workspaceData: {
      teams: SAMPLE_TEAMS,
      activeTeamId: 1002,
      projects: SAMPLE_PROJECTS_BY_TEAM[1002],
    },
    cachedTeams: SAMPLE_TEAMS,
  });

  assert.equal(resolved.isTeamProjectsLoading, false);
  assert.equal(resolved.effectiveTeamId, 1002);
  assert.equal(resolved.effectiveProjectId, 2101);
  assert.equal(resolved.projects.length, 2);
});

test('sample workspace contains distinct projects with non-overlapping issues, sprints, and requirements', () => {
  assert.equal(SAMPLE_TEAMS.length, 2);
  const chk = SAMPLE_PROJECT_BUNDLES[2001];
  const mob = SAMPLE_PROJECT_BUNDLES[2002];
  const api = SAMPLE_PROJECT_BUNDLES[2101];
  const prt = SAMPLE_PROJECT_BUNDLES[2102];

  assert.ok(chk && mob && api && prt);
  assert.notEqual(chk.issues[0].issue_id, mob.issues[0].issue_id);
  assert.notEqual(chk.issues[0].issue_id, api.issues[0].issue_id);
  assert.notEqual(api.issues[0].issue_id, prt.issues[0].issue_id);
  assert.notEqual(chk.sprints[0].sprint_name, mob.sprints[0].sprint_name);
  assert.notEqual(chk.requirements[0].title, mob.requirements[0].title);
});
