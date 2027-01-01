'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Globe,
  Laptop,
  Rocket,
  Server,
  Terminal,
  X,
} from 'lucide-react';
import {
  buildAntigravityCliCommand,
  buildAntigravityDeepLink,
  buildAntigravityJsonPayload,
  buildAntigravityMarkdown,
  buildTaskFileName,
  DEFAULT_EXPORT_OPTIONS,
  loadSavedAntigravityConfig,
  saveAntigravityConfig,
  type AntigravityExportOptions,
  type AntigravityProjectConfig,
} from '@/lib/antigravity-export';
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraIssue,
  BugasuraUser,
} from '@/lib/types';

interface AntigravityExportModalProps {
  issue: BugasuraIssue;
  assignees: BugasuraUser[];
  comments: BugasuraComment[];
  attachments: BugasuraAttachment[];
  teamName?: string;
  projectId?: number | null;
  projectName?: string;
  projectPrefix?: string;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AntigravityExportModal({
  issue,
  assignees,
  comments,
  attachments,
  teamName,
  projectId,
  projectName,
  projectPrefix,
  onClose,
  onNotify,
}: AntigravityExportModalProps) {
  const [config, setConfig] = useState<AntigravityProjectConfig>(() =>
    loadSavedAntigravityConfig(projectId, issue)
  );
  const [options, setOptions] = useState<AntigravityExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const [copiedTarget, setCopiedTarget] = useState<'prompt' | 'cli' | 'uri' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const updateConfig = (patch: Partial<AntigravityProjectConfig>) => {
    setValidationError(null);
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAntigravityConfig(projectId, next);
      return next;
    });
  };

  const mdFileName = useMemo(() => buildTaskFileName(issue, 'md'), [issue]);
  const jsonFileName = useMemo(() => buildTaskFileName(issue, 'json'), [issue]);

  const exportCtx = useMemo(
    () => ({
      issue,
      assignees,
      comments,
      attachments,
      teamName,
      projectName,
      projectPrefix,
      config,
      options,
    }),
    [issue, assignees, comments, attachments, teamName, projectName, projectPrefix, config, options]
  );

  const markdownPrompt = useMemo(() => buildAntigravityMarkdown(exportCtx), [exportCtx]);
  const deepLink = useMemo(() => buildAntigravityDeepLink(config), [config]);
  const cliCommand = useMemo(
    () => buildAntigravityCliCommand(config, mdFileName),
    [config, mdFileName]
  );

  const flashCopied = (which: 'prompt' | 'cli' | 'uri', msg: string) => {
    setCopiedTarget(which);
    onNotify?.(msg);
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === which ? null : prev));
    }, 2200);
  };

  const handleCopyPrompt = async () => {
    const ok = await copyText(markdownPrompt);
    if (ok) flashCopied('prompt', 'Antigravity task prompt copied to clipboard');
  };

  const handleCopyCli = async () => {
    const ok = await copyText(cliCommand);
    if (ok) flashCopied('cli', 'Antigravity CLI command copied');
  };

  const handleOpenInAntigravity = async () => {
    if (config.mode === 'local' && !config.localPath.trim()) {
      setValidationError('Enter your local project folder path before launching Antigravity.');
      return;
    }
    if (config.mode === 'remote' && config.remoteType === 'ssh') {
      if (!config.remoteHost.trim() || !config.remotePath.trim()) {
        setValidationError('Enter both SSH host and remote project path to open over SSH.');
        return;
      }
    }
    if (config.mode === 'remote' && config.remoteType === 'git') {
      if (!config.remoteRepoUrl.trim()) {
        setValidationError('Enter a remote Git repository URL.');
        return;
      }
      await copyText(`${cliCommand}\n\n${markdownPrompt}`);
      flashCopied('cli', 'Copied clone + Antigravity launch command and task prompt');
      return;
    }

    await copyText(markdownPrompt);
    if (deepLink) {
      // Navigate via temporary anchor so iframe/sandbox does not call window.open
      const anchor = document.createElement('a');
      anchor.href = deepLink;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      flashCopied('uri', 'Opening project in Antigravity — task prompt copied to clipboard');
    }
  };

  const handleDownloadMarkdown = () => {
    triggerFileDownload(mdFileName, markdownPrompt, 'text/markdown;charset=utf-8');
    onNotify?.(`Downloaded ${mdFileName}`);
  };

  const handleDownloadJson = () => {
    const payload = buildAntigravityJsonPayload(exportCtx);
    triggerFileDownload(
      jsonFileName,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    onNotify?.(`Downloaded ${jsonFileName}`);
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-[#091E42]/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="antigravity-export-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[94dvh] sm:h-auto sm:max-h-[90vh] w-full sm:max-w-2xl flex-col rounded-t-xl sm:rounded-xl border border-[#DFE1E6] bg-white shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EBECF0] px-4 sm:px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0C66E4] text-white">
              <Rocket className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="antigravity-export-title"
                className="truncate text-sm sm:text-base font-bold text-[#172B4D]"
              >
                Export to Antigravity
              </h2>
              <p className="truncate text-xs text-[#626F86]">
                {issue.issue_id || `#${issue.issue_key}`} · {issue.summary}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Antigravity export dialog"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-[#626F86] hover:bg-[#F1F2F4] hover:text-[#172B4D] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="board-scroll flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {validationError ? (
            <div
              role="alert"
              className="rounded-md border border-[#FFBDAD] bg-[#FFECEB] px-3 py-2 text-xs font-medium text-[#AE2A19]"
            >
              {validationError}
            </div>
          ) : null}

          {/* Target Mode Toggle: Local vs Remote */}
          <div>
            <p className="text-xs font-bold text-[#44546F] mb-2">Target project location</p>
            <div
              role="tablist"
              aria-label="Antigravity project location"
              className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#F1F2F4] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={config.mode === 'local'}
                onClick={() => updateConfig({ mode: 'local' })}
                className={`flex min-h-[40px] items-center justify-center gap-2 rounded-md px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  config.mode === 'local'
                    ? 'bg-white text-[#172B4D] shadow-xs'
                    : 'text-[#44546F] hover:text-[#172B4D]'
                }`}
              >
                <Laptop className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Local project</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={config.mode === 'remote'}
                onClick={() => updateConfig({ mode: 'remote' })}
                className={`flex min-h-[40px] items-center justify-center gap-2 rounded-md px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  config.mode === 'remote'
                    ? 'bg-white text-[#172B4D] shadow-xs'
                    : 'text-[#44546F] hover:text-[#172B4D]'
                }`}
              >
                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Remote project</span>
              </button>
            </div>
          </div>

          {/* Local or Remote Fields */}
          {config.mode === 'local' ? (
            <div className="space-y-3 rounded-lg border border-[#EBECF0] bg-[#FAFBFC] p-3.5">
              <div>
                <label
                  htmlFor="ag-local-path"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#44546F] mb-1"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[#626F86]" aria-hidden="true" />
                  <span>Local workspace folder path</span>
                </label>
                <input
                  id="ag-local-path"
                  type="text"
                  value={config.localPath}
                  onChange={(e) => updateConfig({ localPath: e.target.value })}
                  placeholder="/Users/you/projects/my-app  or  C:\projects\my-app"
                  className="w-full rounded-md border border-[#CFD5DC] bg-white px-3 py-2 font-mono text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
                />
                <p className="mt-1 text-[11px] text-[#626F86]">
                  Saved automatically for {projectName || 'this project'} in your browser.
                </p>
              </div>
              <div>
                <label
                  htmlFor="ag-branch"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#44546F] mb-1"
                >
                  <GitBranch className="h-3.5 w-3.5 text-[#626F86]" aria-hidden="true" />
                  <span>Suggested Git branch</span>
                </label>
                <input
                  id="ag-branch"
                  type="text"
                  value={config.branchName}
                  onChange={(e) => updateConfig({ branchName: e.target.value })}
                  placeholder="fix/issue-id"
                  className="w-full rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 font-mono text-xs text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-[#EBECF0] bg-[#FAFBFC] p-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateConfig({ remoteType: 'ssh' })}
                  aria-pressed={config.remoteType === 'ssh'}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    config.remoteType === 'ssh'
                      ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4]'
                      : 'border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F7F8F9]'
                  }`}
                >
                  <Server className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>SSH Remote</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ remoteType: 'git' })}
                  aria-pressed={config.remoteType === 'git'}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    config.remoteType === 'git'
                      ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4]'
                      : 'border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F7F8F9]'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Git Repository URL</span>
                </button>
              </div>

              {config.remoteType === 'ssh' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="ag-remote-host"
                      className="block text-xs font-semibold text-[#44546F] mb-1"
                    >
                      SSH host alias or user@host
                    </label>
                    <input
                      id="ag-remote-host"
                      type="text"
                      value={config.remoteHost}
                      onChange={(e) => updateConfig({ remoteHost: e.target.value })}
                      placeholder="dev@staging.company.io"
                      className="w-full rounded-md border border-[#CFD5DC] bg-white px-3 py-2 font-mono text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ag-remote-path"
                      className="block text-xs font-semibold text-[#44546F] mb-1"
                    >
                      Remote folder path
                    </label>
                    <input
                      id="ag-remote-path"
                      type="text"
                      value={config.remotePath}
                      onChange={(e) => updateConfig({ remotePath: e.target.value })}
                      placeholder="/srv/repos/checkout-web"
                      className="w-full rounded-md border border-[#CFD5DC] bg-white px-3 py-2 font-mono text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="ag-remote-repo"
                    className="block text-xs font-semibold text-[#44546F] mb-1"
                  >
                    Remote Git repository URL
                  </label>
                  <input
                    id="ag-remote-repo"
                    type="text"
                    value={config.remoteRepoUrl}
                    onChange={(e) => updateConfig({ remoteRepoUrl: e.target.value })}
                    placeholder="https://github.com/org/repo.git  or  git@github.com:org/repo.git"
                    className="w-full rounded-md border border-[#CFD5DC] bg-white px-3 py-2 font-mono text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="ag-remote-branch"
                  className="block text-xs font-semibold text-[#44546F] mb-1"
                >
                  Suggested Git branch
                </label>
                <input
                  id="ag-remote-branch"
                  type="text"
                  value={config.branchName}
                  onChange={(e) => updateConfig({ branchName: e.target.value })}
                  className="w-full rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 font-mono text-xs text-[#172B4D] focus:border-[#0C66E4] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Included task context toggles */}
          <div>
            <p className="text-xs font-bold text-[#44546F] mb-2">Include in exported task</p>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#172B4D]">
              {(
                [
                  ['includeDescription', 'Description'],
                  ['includeEnvironment', 'Environment'],
                  ['includeAttachments', `Attachments (${attachments.length})`],
                  ['includeComments', `Comments (${comments.length})`],
                  ['includeChecklist', 'Agent checklist'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded accent-[#0C66E4]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* CLI & Deep Link preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#44546F]">
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CLI launch command</span>
              </span>
              <button
                type="button"
                onClick={handleCopyCli}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#0C66E4] hover:bg-[#E9F2FF] cursor-pointer"
              >
                {copiedTarget === 'cli' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#1F845A]" aria-hidden="true" />
                    <span className="text-[#1F845A]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy command</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-md border border-[#E2E5E9] bg-[#172B4D] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[#F1F2F4]">
              {cliCommand}
            </pre>
            {deepLink ? (
              <p className="truncate font-mono text-[11px] text-[#626F86]" title={deepLink}>
                Deep link: <span className="text-[#172B4D]">{deepLink}</span>
              </p>
            ) : null}
          </div>

          {/* Prompt preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#44546F]">
                Antigravity task prompt preview
              </span>
              <span className="font-mono text-[11px] text-[#626F86]">{mdFileName}</span>
            </div>
            <pre className="board-scroll max-h-48 overflow-auto rounded-md border border-[#E2E5E9] bg-[#FAFBFC] p-3 font-mono text-[11px] leading-relaxed text-[#172B4D] whitespace-pre-wrap">
              {markdownPrompt}
            </pre>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBECF0] bg-[#FAFBFC] px-4 sm:px-5 py-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#172B4D] hover:bg-[#F1F2F4] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download .md</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#172B4D] hover:bg-[#F1F2F4] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download .json</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#CFD5DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#172B4D] hover:bg-[#F1F2F4] cursor-pointer"
            >
              {copiedTarget === 'prompt' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#1F845A]" aria-hidden="true" />
                  <span className="text-[#1F845A]">Prompt copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy prompt</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenInAntigravity}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0C66E4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0055CC] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {config.mode === 'remote' && config.remoteType === 'git'
                  ? 'Copy clone & task'
                  : 'Open in Antigravity'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
