export type AuthScheme = 'Basic' | 'Bearer';

export type WorkspaceMode = 'live' | 'sample';

export type ActiveView = 'board' | 'list' | 'sprints' | 'requirements' | 'team';

export type IssueSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type IssueType =
  | 'BUG'
  | 'OBSERVATION'
  | 'QUESTION'
  | 'SUGGESTION'
  | 'IMPROVEMENT'
  | 'NEW FEATURE';

export type SprintStatus = 'SCHEDULED' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface BugasuraStatus {
  name: string;
  type: string;
  color: string;
  order: number;
}

export interface BugasuraUser {
  user_id: number;
  first_name?: string;
  last_name?: string;
  name?: string;
  email_id: string;
  plan?: string;
  is_owner?: number;
  is_admin?: number;
  is_team_admin?: number;
  account_active?: number;
  is_invitation_accepted?: number;
  profile_image?: string;
}

export interface BugasuraTeam {
  team_id: number;
  team_name: string;
  owner_name?: string;
  owner_email_id?: string;
  team_members_count?: number;
  plan?: string;
  standard_status_list?: string;
  statuses?: BugasuraStatus[];
}

export interface BugasuraProject {
  project_id: number;
  project_name: string;
  issue_prefix: string;
  platform_type: string;
  platform: string;
  team_id: number;
  team_name?: string;
  status: string;
  public_link_url?: string | null;
}

export interface BugasuraSprint {
  sprint_id: number;
  sprint_name: string;
  project_id: number;
  team_id: number;
  sprint_created?: string;
  start_date?: string;
  end_date?: string;
  duration?: number;
  sprint_status: SprintStatus;
}

export interface BugasuraIssue {
  issue_key: number;
  issue_id: string;
  summary: string;
  description: string;
  status: string;
  issue_type: string;
  tags: string;
  severity: string;
  device_name?: string;
  os_name?: string;
  os_version?: string;
  resolution?: string;
  network_name?: string;
  browser_name?: string;
  browser_version?: string;
  platform_type?: string;
  platform?: string;
  is_public?: number;
  creator_id?: number;
  creator_name?: string;
  created_date?: string;
  last_modified_by?: number;
  last_modified_date?: string;
  sprint_id: number;
  sprint_name?: string;
  project_id: number;
  project_name?: string;
  assignees?: BugasuraUser[];
}

export interface BugasuraComment {
  comment_id: number;
  issue_key?: number;
  comment: string;
  creator_id?: number | string;
  creator_name?: string;
  created_date?: string;
  created_dt?: string;
  last_modified?: string;
  is_public_comment?: number;
  is_system_comment?: number;
  comment_template?: string | null;
  parent_comment_id?: number | null;
  is_deleted?: number;
  requirement_id?: number;
}

export interface BugasuraAttachment {
  name: string;
  url: string;
  added_by?: string;
  added_date?: string;
}

export interface BugasuraRequirement {
  requirement_id: number;
  app_id: number;
  folder_id: number;
  title: string;
  details: string | null;
  source?: string;
  priority: string;
  severity?: string;
  tags: string | null;
  creator_id?: number;
  creator_name?: string;
  created_date?: string;
  last_modified?: string;
  parent_requirement_id?: number | null;
}

export interface BugasuraFolder {
  id: number;
  name: string;
  parent_id: number | null;
  children?: BugasuraFolder[];
}

export interface IssueFilters {
  search: string;
  sprintId: number | 'all';
  severity: string;
  issueType: string;
  assigneeId: number | 'all' | 'me' | 'unassigned';
  sortBy: 'issue_id' | 'severity' | 'status' | 'created_date' | 'issue_type';
}

export interface CommentTreeNode extends BugasuraComment {
  replies: CommentTreeNode[];
}
