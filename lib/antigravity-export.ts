import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  isDeletedComment,
  isSystemComment,
  parseTags,
  stripHtmlSafely,
} from './bugasura-utils';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraIssue,
  BugasuraUser,
} from './types';

export type AntigravityTargetMode = 'local' | 'remote';
export type AntigravityRemoteType = 'ssh' | 'git';

export interface AntigravityProjectConfig {
  mode: AntigravityTargetMode;
  localPath: string;
  remoteType: AntigravityRemoteType;
  remoteHost: string;
  remotePath: string;
  remoteRepoUrl: string;
  branchName: string;
}

export interface AntigravityExportOptions {
  includeDescription: boolean;
  includeEnvironment: boolean;
  includeAttachments: boolean;
  includeComments: boolean;
  includeChecklist: boolean;
}

export interface AntigravityExportContext {
  issue: BugasuraIssue;
  assignees: BugasuraUser[];
  comments: BugasuraComment[];
  attachments: BugasuraAttachment[];
  teamName?: string;
  projectName?: string;
  projectPrefix?: string;
  config: AntigravityProjectConfig;
  options: AntigravityExportOptions;
}

export const DEFAULT_EXPORT_OPTIONS: AntigravityExportOptions = {
  includeDescription: true,
  includeEnvironment: true,
  includeAttachments: true,
  includeComments: true,
  includeChecklist: true,
};

const STORAGE_KEY_PREFIX = 'bugasura_antigravity_target_v1:';

export function suggestBranchName(issue: Pick<BugasuraIssue, 'issue_id' | 'issue_key' | 'issue_type' | 'summary'>): string {
  const typeLower = (issue.issue_type || 'bug').toLowerCase();
  const prefix =
    typeLower.includes('feature') || typeLower.includes('improvement')
      ? 'feat'
      : typeLower.includes('bug')
        ? 'fix'
        : 'task';

  const idSlug = (issue.issue_id || `issue-${issue.issue_key}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const summarySlug = (issue.summary || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/g, '');

  return [prefix, [idSlug, summarySlug].filter(Boolean).join('-')].join('/');
}

export function getDefaultProjectConfig(
  issue: Pick<BugasuraIssue, 'issue_id' | 'issue_key' | 'issue_type' | 'summary'>
): AntigravityProjectConfig {
  return {
    mode: 'local',
    localPath: '',
    remoteType: 'ssh',
    remoteHost: '',
    remotePath: '',
    remoteRepoUrl: '',
    branchName: suggestBranchName(issue),
  };
}

export function loadSavedAntigravityConfig(
  projectId: number | null | undefined,
  issue: Pick<BugasuraIssue, 'issue_id' | 'issue_key' | 'issue_type' | 'summary'>
): AntigravityProjectConfig {
  const fallback = getDefaultProjectConfig(issue);
  if (typeof window === 'undefined' || !projectId) return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${projectId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AntigravityProjectConfig>;
    return {
      mode: parsed.mode === 'remote' ? 'remote' : 'local',
      localPath: typeof parsed.localPath === 'string' ? parsed.localPath : '',
      remoteType: parsed.remoteType === 'git' ? 'git' : 'ssh',
      remoteHost: typeof parsed.remoteHost === 'string' ? parsed.remoteHost : '',
      remotePath: typeof parsed.remotePath === 'string' ? parsed.remotePath : '',
      remoteRepoUrl: typeof parsed.remoteRepoUrl === 'string' ? parsed.remoteRepoUrl : '',
      branchName: suggestBranchName(issue),
    };
  } catch {
    return fallback;
  }
}

export function saveAntigravityConfig(
  projectId: number | null | undefined,
  config: AntigravityProjectConfig
): void {
  if (typeof window === 'undefined' || !projectId) return;
  try {
    const toStore = {
      mode: config.mode,
      localPath: config.localPath.trim(),
      remoteType: config.remoteType,
      remoteHost: config.remoteHost.trim(),
      remotePath: config.remotePath.trim(),
      remoteRepoUrl: config.remoteRepoUrl.trim(),
    };
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${projectId}`, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function normalizePosixPath(raw: string): string {
  const trimmed = raw.trim().replace(/\\/g, '/');
  if (!trimmed) return '';
  // Windows drive path like C:/Users/dev -> /C:/Users/dev for URI
  if (/^[a-zA-Z]:\//.test(trimmed)) return `/${trimmed}`;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function shellQuote(value: string): string {
  if (!value) return "''";
  if (/^[a-zA-Z0-9._/@:+-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function deriveRepoDirName(repoUrl: string): string {
  const cleaned = repoUrl.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  const parts = cleaned.split(/[/:]/).filter(Boolean);
  return parts[parts.length - 1] || 'project';
}

/**
 * Builds the `antigravity://` deep link URI when a local path or remote SSH target is configured.
 * Returns null when required target fields are empty or when using a Git URL that must be cloned first.
 */
export function buildAntigravityDeepLink(config: AntigravityProjectConfig): string | null {
  if (config.mode === 'local') {
    const normalized = normalizePosixPath(config.localPath);
    if (!normalized) return null;
    const encodedPath = normalized
      .split('/')
      .map((seg, i) => (i === 0 ? seg : encodeURIComponent(seg)))
      .join('/');
    return `antigravity://file${encodedPath}`;
  }

  if (config.remoteType === 'ssh') {
    const host = config.remoteHost.trim();
    const path = normalizePosixPath(config.remotePath);
    if (!host || !path) return null;
    const encodedPath = path
      .split('/')
      .map((seg, i) => (i === 0 ? seg : encodeURIComponent(seg)))
      .join('/');
    return `antigravity://vscode-remote/ssh-remote+${encodeURIComponent(host)}${encodedPath}`;
  }

  return null;
}

/**
 * Builds a copy-ready CLI command for opening the local or remote project in Antigravity.
 */
export function buildAntigravityCliCommand(
  config: AntigravityProjectConfig,
  taskFileName: string
): string {
  const branch = config.branchName.trim();

  if (config.mode === 'local') {
    const targetPath = config.localPath.trim() || '/path/to/your/project';
    const branchCmd = branch ? ` && git -C ${shellQuote(targetPath)} checkout -B ${shellQuote(branch)}` : '';
    return `antigravity ${shellQuote(targetPath)}${branchCmd}`;
  }

  if (config.remoteType === 'ssh') {
    const host = config.remoteHost.trim() || 'user@remote-host';
    const remotePath = config.remotePath.trim() || '/workspace/project';
    return `antigravity --remote ${shellQuote(`ssh-remote+${host}`)} ${shellQuote(remotePath)}`;
  }

  const repoUrl = config.remoteRepoUrl.trim() || 'https://github.com/org/repo.git';
  const dirName = deriveRepoDirName(repoUrl);
  const branchCmd = branch ? ` && git checkout -B ${shellQuote(branch)}` : '';
  return `git clone ${shellQuote(repoUrl)} && cd ${shellQuote(dirName)}${branchCmd} && antigravity .  # Task spec: ${taskFileName}`;
}

export function buildTaskFileName(
  issue: Pick<BugasuraIssue, 'issue_id' | 'issue_key'>,
  ext: 'md' | 'json'
): string {
  const base = (issue.issue_id || `issue-${issue.issue_key}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'task'}-antigravity.${ext}`;
}

/**
 * Builds a clean, structured Markdown prompt ready to paste into Antigravity Agent
 * or save into `.antigravity/` / project root.
 */
export function buildAntigravityMarkdown(ctx: AntigravityExportContext): string {
  const { issue, assignees, comments, attachments, teamName, projectName, config, options } = ctx;
  const issueCode = issue.issue_id || `#${issue.issue_key}`;
  const tags = parseTags(issue.tags);
  const lines: string[] = [];

  lines.push(`# [${issueCode}] ${issue.summary}`);
  lines.push('');
  lines.push('## Task Metadata');
  lines.push(`- **Issue ID**: ${issueCode}`);
  lines.push(`- **Type**: ${formatIssueTypeLabel(issue.issue_type)}`);
  lines.push(`- **Severity**: ${formatSeverityLabel(issue.severity)}`);
  lines.push(`- **Status**: ${issue.status || 'New'}`);
  if (teamName || projectName) {
    lines.push(`- **Bugasura Workspace**: ${[teamName, projectName].filter(Boolean).join(' / ')}`);
  }
  if (issue.sprint_name) {
    lines.push(`- **Sprint**: ${issue.sprint_name}`);
  }
  if (assignees.length > 0) {
    lines.push(
      `- **Assigned To**: ${assignees
        .map((a) => (a.email_id ? `${a.name || a.email_id} <${a.email_id}>` : a.name || `User #${a.user_id}`))
        .join(', ')}`
    );
  } else {
    lines.push('- **Assigned To**: Unassigned');
  }
  if (issue.creator_name) {
    lines.push(`- **Reported By**: ${issue.creator_name}`);
  }
  if (tags.length > 0) {
    lines.push(`- **Tags**: ${tags.join(', ')}`);
  }

  lines.push('');
  lines.push('## Target Project (Antigravity)');
  if (config.mode === 'local') {
    lines.push('- **Location**: Local workspace');
    lines.push(`- **Local Path**: \`${config.localPath.trim() || '<set local project path>'}\``);
  } else if (config.remoteType === 'ssh') {
    lines.push('- **Location**: Remote workspace (SSH)');
    lines.push(`- **SSH Host**: \`${config.remoteHost.trim() || '<set ssh host>'}\``);
    lines.push(`- **Remote Path**: \`${config.remotePath.trim() || '<set remote path>'}\``);
  } else {
    lines.push('- **Location**: Remote Git repository');
    lines.push(`- **Repository URL**: ${config.remoteRepoUrl.trim() || '<set git repository url>'}`);
  }
  if (config.branchName.trim()) {
    lines.push(`- **Suggested Branch**: \`${config.branchName.trim()}\``);
  }

  if (options.includeDescription) {
    const cleanDesc = stripHtmlSafely(issue.description || '');
    lines.push('');
    lines.push('## Description');
    lines.push(cleanDesc || '_No description provided._');
  }

  if (options.includeEnvironment) {
    const envPairs: Array<[string, string | undefined]> = [
      ['Device', issue.device_name],
      ['OS', [issue.os_name, issue.os_version].filter(Boolean).join(' ') || undefined],
      ['Browser', [issue.browser_name, issue.browser_version].filter(Boolean).join(' ') || undefined],
      ['Resolution', issue.resolution],
      ['Network', issue.network_name],
      ['Platform', [issue.platform_type, issue.platform].filter(Boolean).join(' · ') || undefined],
    ].filter((pair): pair is [string, string] => Boolean(pair[1]));

    if (envPairs.length > 0) {
      lines.push('');
      lines.push('## Environment');
      for (const [label, val] of envPairs) {
        lines.push(`- **${label}**: ${val}`);
      }
    }
  }

  if (options.includeAttachments && attachments.length > 0) {
    lines.push('');
    lines.push('## Attachments');
    for (const att of attachments) {
      const label = att.name || 'Attachment';
      lines.push(att.url ? `- [${label}](${att.url})` : `- ${label}`);
    }
  }

  if (options.includeComments) {
    const userComments = comments.filter((c) => !isSystemComment(c) && !isDeletedComment(c));
    if (userComments.length > 0) {
      lines.push('');
      lines.push('## Recent Discussion');
      for (const c of userComments.slice(-8)) {
        const text = stripHtmlSafely(c.comment || '');
        if (!text) continue;
        const author = c.creator_name || 'Team member';
        lines.push(`- **${author}**: ${text}`);
      }
    }
  }

  if (options.includeChecklist) {
    lines.push('');
    lines.push('## Antigravity Agent Instructions');
    lines.push('1. Inspect the relevant files in the target project and reproduce the reported behavior.');
    lines.push('2. Identify the root cause and implement a minimal, clean fix.');
    lines.push('3. Add or update automated tests covering the fix and edge cases.');
    lines.push('4. Run typecheck, lint, and tests, then summarize the changes for review.');
  }

  return lines.join('\n');
}

export function buildAntigravityJsonPayload(ctx: AntigravityExportContext): Record<string, unknown> {
  const { issue, assignees, comments, attachments, teamName, projectName, projectPrefix, config, options } = ctx;
  const taskFileName = buildTaskFileName(issue, 'md');
  const userComments = comments
    .filter((c) => !isSystemComment(c) && !isDeletedComment(c))
    .map((c) => ({
      author: c.creator_name || 'Team member',
      createdAt: c.created_date || c.created_dt || null,
      body: stripHtmlSafely(c.comment || ''),
    }));

  return {
    schema: 'antigravity.task.v1',
    exportedAt: new Date().toISOString(),
    source: {
      provider: 'bugasura',
      team: teamName || null,
      project: projectName || null,
      projectPrefix: projectPrefix || null,
    },
    target: {
      mode: config.mode,
      localPath: config.mode === 'local' ? config.localPath.trim() || null : null,
      remoteType: config.mode === 'remote' ? config.remoteType : null,
      remoteHost: config.mode === 'remote' && config.remoteType === 'ssh' ? config.remoteHost.trim() || null : null,
      remotePath: config.mode === 'remote' && config.remoteType === 'ssh' ? config.remotePath.trim() || null : null,
      remoteRepoUrl:
        config.mode === 'remote' && config.remoteType === 'git' ? config.remoteRepoUrl.trim() || null : null,
      branch: config.branchName.trim() || null,
      deepLink: buildAntigravityDeepLink(config),
      cliCommand: buildAntigravityCliCommand(config, taskFileName),
    },
    task: {
      issueKey: issue.issue_key,
      issueId: issue.issue_id,
      summary: issue.summary,
      description: options.includeDescription ? stripHtmlSafely(issue.description || '') : undefined,
      type: issue.issue_type,
      severity: issue.severity,
      status: issue.status,
      sprint: issue.sprint_name || null,
      tags: parseTags(issue.tags),
      assignedTo: assignees.map((a) => ({
        userId: a.user_id,
        name: a.name || a.email_id || `User #${a.user_id}`,
        email: a.email_id || null,
      })),
      reportedBy: issue.creator_name || null,
      environment: options.includeEnvironment
        ? {
            device: issue.device_name || null,
            os: [issue.os_name, issue.os_version].filter(Boolean).join(' ') || null,
            browser: [issue.browser_name, issue.browser_version].filter(Boolean).join(' ') || null,
            resolution: issue.resolution || null,
            network: issue.network_name || null,
          }
        : undefined,
      attachments: options.includeAttachments
        ? attachments.map((a) => ({ name: a.name, url: a.url || null }))
        : undefined,
      comments: options.includeComments ? userComments : undefined,
    },
    prompt: buildAntigravityMarkdown(ctx),
  };
}
