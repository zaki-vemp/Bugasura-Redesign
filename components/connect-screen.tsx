'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Columns3,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  MessageSquare,
} from 'lucide-react';
import type { AuthScheme } from '@/lib/types';
import { InlineErrorBanner } from './issue-icons';
import { OfflineBanner, PWAInstallButton } from './pwa-install-button';

interface ConnectScreenProps {
  onConnect: (scheme: AuthScheme, token: string) => Promise<void>;
  onOAuthConnected: () => Promise<void>;
  onStartSample: () => void;
  connecting: boolean;
  error: string | null;
  onClearError: () => void;
}

export function ConnectScreen({
  onConnect,
  onOAuthConnected,
  onStartSample,
  connecting,
  error,
  onClearError,
}: ConnectScreenProps) {
  const [scheme, setScheme] = useState<AuthScheme>('Basic');
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [oauthConnecting, setOauthConnecting] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [oauthSetupCallback, setOauthSetupCallback] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { oauthConfigured?: boolean } | null) => {
        if (active && data && typeof data.oauthConfigured === 'boolean') {
          setOauthConfigured(data.oauthConfigured);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      const data = event.data as { type?: string; error?: string } | null;
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setOauthConnecting(false);
        setOauthError(null);
        setOauthSetupCallback(null);
        void onOAuthConnected();
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setOauthConnecting(false);
        setOauthError(data.error || 'Bugasura sign-in failed. Please try again.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onOAuthConnected]);

  const handleBugasuraSignIn = async () => {
    onClearError();
    setOauthError(null);
    setOauthSetupCallback(null);
    setOauthConnecting(true);

    try {
      const response = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await response.json().catch(() => ({}))) as {
        configured?: boolean;
        url?: string;
        redirectUri?: string;
        error?: string;
      };

      if (!response.ok || !data.url) {
        setOauthConnecting(false);
        if (data.configured === false) {
          setOauthSetupCallback(
            data.redirectUri || `${window.location.origin}/auth/callback`
          );
          setOauthError(
            data.error ||
              'Bugasura OAuth is not configured yet. Add BUGASURA_CLIENT_ID and BUGASURA_CLIENT_SECRET in Settings > Secrets, or connect with your API key below.'
          );
        } else {
          setOauthError(data.error || 'Could not start Bugasura sign-in.');
        }
        return;
      }

      const authWindow = window.open(
        data.url,
        'bugasura_oauth',
        'width=600,height=720'
      );
      if (!authWindow) {
        setOauthConnecting(false);
        setOauthError('Please allow popups for this site to sign in with Bugasura.');
        return;
      }

      popupRef.current = authWindow;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!authWindow.closed) return;
        stopPolling();
        popupRef.current = null;
        setOauthConnecting(false);
        try {
          const statusRes = await fetch('/api/auth/status', { credentials: 'include' });
          if (statusRes.ok) {
            const status = (await statusRes.json()) as { connected?: boolean };
            if (status.connected) {
              await onOAuthConnected();
            }
          }
        } catch {
          // Ignore transient status check errors when popup is closed manually
        }
      }, 500);
    } catch (err) {
      setOauthConnecting(false);
      setOauthError(
        err instanceof Error ? err.message : 'Unable to start Bugasura sign-in.'
      );
    }
  };

  const handleCopyCallback = async () => {
    if (!oauthSetupCallback) return;
    try {
      await navigator.clipboard.writeText(oauthSetupCallback);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setOauthError(null);
    setOauthSetupCallback(null);
    await onConnect(scheme, token.trim());
  };

  const activeError = oauthError || error;
  const displayCallbackUrl = oauthSetupCallback;

  return (
    <div className="min-h-[100dvh] bg-[#F7F8F9] flex flex-col">
      <OfflineBanner />
      <div className="flex-1 flex items-center justify-center p-3 sm:p-8 pb-safe">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-xl border border-[#E2E5E9] bg-white overflow-hidden"
        >
          {/* Left column: compact brand header on mobile, full explanation on desktop */}
          <section className="lg:col-span-6 bg-[#F7F8F9] px-5 py-4 sm:p-8 lg:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E2E5E9]">
            <div>
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0C66E4] text-white">
                    <Columns3 className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <span className="text-base sm:text-lg font-bold tracking-tight text-[#172B4D]">
                    Bugasura Board
                  </span>
                </div>
                <span className="lg:hidden text-[11px] font-medium text-[#626F86]">
                  Mobile &amp; Web
                </span>
              </div>

              <h1 className="hidden lg:block mt-8 text-[32px] font-bold leading-tight tracking-tight text-[#172B4D] text-balance">
                A calmer, Jira-style workspace for Bugasura.
              </h1>
              <p className="mt-2 lg:mt-3 text-xs sm:text-sm lg:text-[15px] leading-relaxed text-[#44546F] max-w-md">
                Connect your existing company account to triage bugs on a clean Kanban board, edit
                issues directly, manage sprints, and handle threaded requirement comments.
              </p>

              <ul className="hidden lg:block mt-8 space-y-4">
                <li className="flex items-start gap-3">
                  <Columns3 className="mt-0.5 h-4 w-4 text-[#0C66E4] shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#172B4D]">Workflow Kanban &amp; List</p>
                    <p className="text-xs text-[#626F86] mt-0.5">
                      Uses your team&apos;s real Bugasura workflow columns with drag-and-drop updates.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-4 w-4 text-[#0C66E4] shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#172B4D]">Requirements &amp; Specs</p>
                    <p className="text-xs text-[#626F86] mt-0.5">
                      Browse, create, edit, and delete project requirements in a two-pane view.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <MessageSquare
                    className="mt-0.5 h-4 w-4 text-[#0C66E4] shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#172B4D]">Full Comment Controls</p>
                    <p className="text-xs text-[#626F86] mt-0.5">
                      Add, reply, edit, and delete issue or requirement comments cleanly.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <div className="hidden lg:flex mt-10 pt-5 border-t border-[#E2E5E9] items-center gap-2 text-xs text-[#626F86]">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Your session is encrypted in an HTTP-only cookie and proxied server-side to
                api.bugasura.io.
              </span>
            </div>
          </section>

          {/* Right column: Bugasura sign-in */}
          <section className="lg:col-span-6 p-5 sm:p-8 lg:p-10 flex flex-col justify-center">
          <div>
            <h2 className="text-xl font-bold text-[#172B4D]">Sign in to your workspace</h2>
            <p className="mt-1.5 text-sm text-[#626F86]">
              {oauthConfigured
                ? 'Sign in directly through Bugasura, or connect with your own API key or access token.'
                : 'Connect with your personal Bugasura API key or access token. Each browser gets its own isolated session.'}
            </p>
          </div>

          {activeError ? (
            <div className="mt-5 space-y-2">
              <InlineErrorBanner
                message={activeError}
                onDismiss={() => {
                  setOauthError(null);
                  setOauthSetupCallback(null);
                  onClearError();
                }}
              />
              {displayCallbackUrl ? (
                <div className="rounded-md border border-[#E2E5E9] bg-[#F7F8F9] p-3 text-xs text-[#44546F]">
                  <p className="font-semibold text-[#172B4D] mb-1">OAuth callback URL</p>
                  <div className="flex items-center justify-between gap-2 rounded border border-[#DFE1E6] bg-white px-2.5 py-1.5">
                    <code className="truncate text-[11px] text-[#172B4D]">
                      {displayCallbackUrl}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyCallback}
                      aria-label="Copy OAuth callback URL"
                      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#0C66E4] hover:bg-[#E9F2FF] cursor-pointer"
                    >
                      {copiedCallback ? (
                        <>
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {oauthConfigured ? (
            <>
              <button
                type="button"
                onClick={handleBugasuraSignIn}
                disabled={oauthConnecting || connecting}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#0C66E4] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0055CC] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {oauthConnecting ? 'Waiting for Bugasura sign-in...' : 'Sign in with Bugasura'}
                </span>
                {!oauthConnecting ? (
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                ) : null}
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#EBECF0]" />
                <span className="text-xs text-[#626F86]">or connect with a token</span>
                <div className="h-px flex-1 bg-[#EBECF0]" />
              </div>
            </>
          ) : (
            <div className="mt-5" />
          )}

          <div
            role="tablist"
            aria-label="Authentication method"
            className="grid grid-cols-2 gap-1 rounded-lg bg-[#F1F2F4] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scheme === 'Basic'}
              onClick={() => {
                setScheme('Basic');
                setOauthError(null);
                setOauthSetupCallback(null);
                onClearError();
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                scheme === 'Basic'
                  ? 'bg-white text-[#172B4D] shadow-sm'
                  : 'text-[#626F86] hover:text-[#172B4D]'
              }`}
            >
              API Key (Basic)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scheme === 'Bearer'}
              onClick={() => {
                setScheme('Bearer');
                setOauthError(null);
                setOauthSetupCallback(null);
                onClearError();
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                scheme === 'Bearer'
                  ? 'bg-white text-[#172B4D] shadow-sm'
                  : 'text-[#626F86] hover:text-[#172B4D]'
              }`}
            >
              Access Token (Bearer)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="bugasura-token"
                className="block text-xs font-semibold text-[#44546F] mb-1.5"
              >
                {scheme === 'Basic' ? 'Bugasura API Key' : 'OAuth Access Token'}
              </label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#626F86]"
                  aria-hidden="true"
                />
                <input
                  id="bugasura-token"
                  type={showToken ? 'text' : 'password'}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder={
                    scheme === 'Basic'
                      ? 'Paste your API key from Bugasura settings'
                      : 'Paste your Bearer OAuth access token'
                  }
                  autoComplete="off"
                  required
                  className="w-full rounded-md border border-[#CFD5DC] bg-white py-2.5 pl-9 pr-10 text-sm text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((prev) => !prev)}
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#626F86] hover:bg-[#F1F2F4] hover:text-[#172B4D] cursor-pointer"
                >
                  {showToken ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {scheme === 'Basic' ? (
                <div className="mt-3 rounded-md border border-[#E2E5E9] bg-[#F7F8F9] p-3.5 text-xs text-[#44546F]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#172B4D]">How to find your API key</p>
                    <a
                      href="https://my.bugasura.io/account/userprofile"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-[#0C66E4] hover:underline"
                    >
                      <span>Open Bugasura</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                  <ol className="mt-2 list-decimal list-inside space-y-1.5 leading-relaxed">
                    <li>
                      Sign in to{' '}
                      <a
                        href="https://my.bugasura.io/account/userprofile"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#0C66E4] hover:underline"
                      >
                        my.bugasura.io/account/userprofile
                      </a>
                    </li>
                    <li>
                      Open your <strong className="font-semibold text-[#172B4D]">API Key</strong>{' '}
                      section and copy your personal key (or generate a new one).
                    </li>
                    <li>Paste it in the box above and select <strong className="font-semibold text-[#172B4D]">Connect workspace</strong>.</li>
                  </ol>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#626F86]">
                  Use Bearer if you already have an OAuth access token issued by Bugasura.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={connecting || oauthConnecting || !token.trim()}
              className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                oauthConfigured
                  ? 'border border-[#0C66E4] bg-white text-[#0C66E4] hover:bg-[#E9F2FF]'
                  : 'bg-[#0C66E4] text-white hover:bg-[#0055CC]'
              }`}
            >
              <span>{connecting ? 'Verifying with Bugasura...' : 'Connect workspace'}</span>
              {!connecting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          </form>

          <button
            type="button"
            onClick={onStartSample}
            className="mt-3 w-full min-h-[44px] rounded-md border border-[#CFD5DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#172B4D] transition-colors hover:bg-[#F1F2F4] cursor-pointer"
          >
            Preview with sample data
          </button>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <PWAInstallButton variant="inline" />
            <span className="lg:hidden inline-flex items-center gap-1.5 text-[11px] text-[#626F86]">
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              Encrypted HTTP-only session
            </span>
          </div>
        </section>
        </motion.div>
      </div>
    </div>
  );
}
