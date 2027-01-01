import type { WorkspaceData } from './query-keys';
import type { BugasuraProject, BugasuraTeam } from './types';

export interface ResolvedWorkspaceSelection {
  teams: BugasuraTeam[];
  effectiveTeamId: number | null;
  projects: BugasuraProject[];
  effectiveProjectId: number | null;
  /**
   * True when the user picked a new team and its project list has not arrived yet.
   * Callers must never bind stale projects from a previously viewed team.
   */
  isTeamProjectsLoading: boolean;
}

/**
 * Resolves the active team and project from independent Teams and Projects queries
 * without leaking projects from an older team or getting stuck when a team has 0 projects.
 */
export function resolveAsyncWorkspaceSelection(params: {
  selectedTeamId: number | null;
  selectedProjectId: number | null;
  teams: BugasuraTeam[];
  projects?: BugasuraProject[];
  projectsPending: boolean;
}): ResolvedWorkspaceSelection {
  const { selectedTeamId, selectedProjectId, teams, projects, projectsPending } = params;

  const selectedTeamValid =
    selectedTeamId !== null && teams.some((t) => Number(t.team_id) === Number(selectedTeamId));

  const effectiveTeamId = selectedTeamValid
    ? selectedTeamId
    : selectedTeamId ?? teams[0]?.team_id ?? null;

  if (effectiveTeamId === null || projectsPending || projects === undefined) {
    return {
      teams,
      effectiveTeamId,
      projects: [],
      effectiveProjectId: null,
      isTeamProjectsLoading: effectiveTeamId !== null && projectsPending,
    };
  }

  const selectedProjectValid =
    selectedProjectId !== null &&
    projects.some((p) => Number(p.project_id) === Number(selectedProjectId));

  const effectiveProjectId = selectedProjectValid
    ? selectedProjectId
    : projects[0]?.project_id ?? null;

  return {
    teams,
    effectiveTeamId,
    projects,
    effectiveProjectId,
    isTeamProjectsLoading: false,
  };
}

/**
 * Resolves the active team and project from a combined WorkspaceData payload
 * safely without leaking projects from an older team.
 */
export function resolveWorkspaceSelection(params: {
  selectedTeamId: number | null;
  selectedProjectId: number | null;
  workspaceData?: WorkspaceData;
  cachedTeams?: BugasuraTeam[];
}): ResolvedWorkspaceSelection {
  const { selectedTeamId, selectedProjectId, workspaceData, cachedTeams = [] } = params;

  const teams =
    workspaceData?.teams && workspaceData.teams.length > 0 ? workspaceData.teams : cachedTeams;

  const effectiveTeamId =
    selectedTeamId ?? workspaceData?.activeTeamId ?? teams[0]?.team_id ?? null;

  const dataMatchesTeam =
    workspaceData !== undefined &&
    effectiveTeamId !== null &&
    Number(workspaceData.activeTeamId) === Number(effectiveTeamId);

  if (!dataMatchesTeam) {
    return {
      teams,
      effectiveTeamId,
      projects: [],
      effectiveProjectId: null,
      isTeamProjectsLoading: effectiveTeamId !== null,
    };
  }

  const projects = workspaceData.projects || [];
  const selectedProjectValid =
    selectedProjectId !== null &&
    projects.some((p) => Number(p.project_id) === Number(selectedProjectId));

  const effectiveProjectId = selectedProjectValid
    ? selectedProjectId
    : projects[0]?.project_id ?? null;

  return {
    teams,
    effectiveTeamId,
    projects,
    effectiveProjectId,
    isTeamProjectsLoading: false,
  };
}
