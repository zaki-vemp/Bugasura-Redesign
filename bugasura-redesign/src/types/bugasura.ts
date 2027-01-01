export type AuthScheme = 'Basic' | 'Bearer';
export type WorkspaceMode = 'live' | 'sample';
export type ActiveTab = 'board' | 'list' | 'sprints' | 'requirements' | 'team';

export interface BugasuraUser {
  user_id: number;
  name?: string;
  first_name?: string;
  last_name?: string;
  email_id?: string;
  is_owner?: number;
  is_admin?: number;
  is_team_admin?: number;
}

export interface BugasuraTeam {
  team_id: number;
  team_name: string;
}

export interface BugasuraProject {
  project_id: number;
  project_name: string;
  issue_prefix?: string;
  team_id?: number;
}

export interface BugasuraStatus {
  name: string;
  type: string;
  color: string;
  order: number;
}

export type SprintStatus = 'SCHEDULED' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface BugasuraSprint {
  sprint_id: number;
  sprint_name: string;
  sprint_status: SprintStatus;
  start_date?: string;
  end_date?: string;
  project_id?: number;
}

export interface BugasuraIssue {
  issue_key: number;
  issue_id: string;
  summary: string;
  description?: string;
  status: string;
  severity: string;
  issue_type: string;
  sprint_id?: number;
  sprint_name?: string;
  tags?: string;
  assignees?: BugasuraUser[];
  creator_name?: string;
  created_date?: string;
  last_modified_date?: string;
  device_name?: string;
  os_name?: string;
  os_version?: string;
  browser_name?: string;
  browser_version?: string;
  resolution?: string;
  network_name?: string;
  platform?: string;
  platform_type?: string;
  project_id?: number;
}

export interface BugasuraComment {
  comment_id: number;
  comment: string;
  creator_name?: string;
  created_date?: string;
  created_dt?: string;
  is_public_comment?: number;
  comment_type?: string;
  is_deleted?: number;
  parent_comment_id?: number | null;
}

export interface CommentTreeNode extends BugasuraComment {
  replies: CommentTreeNode[];
}

export interface BugasuraAttachment {
  attachment_id?: number;
  file_name: string;
  file_url?: string;
  url?: string;
  mime_type?: string;
  file_type?: string;
}

export interface BugasuraFolder {
  folder_id: number;
  folder_name: string;
  sub_folders?: BugasuraFolder[];
}

export interface BugasuraRequirement {
  requirement_id: number;
  title: string;
  details?: string;
  folder_id?: number;
  priority?: string;
  severity?: string;
  tags?: string;
  creator_name?: string;
  last_modified?: string;
  app_id?: number;
}

export interface IssueFilters {
  search: string;
  sprintId: number | 'all';
  severity: string;
  issueType: string;
  assigneeId: number | 'all' | 'me' | 'unassigned';
  sortBy: 'issue_id' | 'status' | 'severity' | 'created_date';
}

export interface StoredCredentials {
  scheme: AuthScheme;
  token: string;
}
