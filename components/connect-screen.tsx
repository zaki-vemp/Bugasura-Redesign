'use client';

import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Columns3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  MessageSquare,
} from 'lucide-react';
import type { AuthScheme } from '@/lib/types';
import { InlineErrorBanner } from './issue-icons';

interface ConnectScreenProps {
  onConnect: (scheme: AuthScheme, token: string) => Promise<void>;
  onStartSample: () => void;
  connecting: boolean;
  error: string | null;
  onClearError: () => void;
}

export function ConnectScreen({
  onConnect,
  onStartSample,
  connecting,
  error,
  onClearError,
}: ConnectScreenProps) {
  const [scheme, setScheme] = useState<AuthScheme>('Basic');
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    await onConnect(scheme, token.trim());
  };

  return (
    <div className="min-h-screen bg-[#F7F8F9] flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-xl border border-[#E2E5E9] bg-white overflow-hidden"
      >
        {/* Left column: clear product explanation */}
        <section className="lg:col-span-6 bg-[#F7F8F9] p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E2E5E9]">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0C66E4] text-white">
                <Columns3 className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <span className="text-lg font-bold tracking-tight text-[#172B4D]">
                Bugasura Board
              </span>
            </div>

            <h1 className="mt-8 text-3xl sm:text-[32px] font-bold leading-tight tracking-tight text-[#172B4D] text-balance">
              A calmer, Jira-style workspace for Bugasura.
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-[#44546F] max-w-md">
              Connect your existing company account to triage bugs on a clean Kanban board, edit
              issues directly, manage sprints, and handle threaded requirement comments.
            </p>

            <ul className="mt-8 space-y-4">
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

          <div className="mt-10 pt-5 border-t border-[#E2E5E9] flex items-center gap-2 text-xs text-[#626F86]">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Your token is encrypted in an HTTP-only session cookie and proxied server-side to
              api.bugasura.io.
            </span>
          </div>
        </section>

        {/* Right column: real authentication form */}
        <section className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div>
            <h2 className="text-xl font-bold text-[#172B4D]">Connect your account</h2>
            <p className="mt-1.5 text-sm text-[#626F86]">
              Sign in with your own Bugasura API key or OAuth access token. Each browser gets an
              isolated session.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication method"
            className="mt-6 grid grid-cols-2 gap-1 rounded-lg bg-[#F1F2F4] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scheme === 'Basic'}
              onClick={() => {
                setScheme('Basic');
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

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error ? <InlineErrorBanner message={error} onDismiss={onClearError} /> : null}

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
              <p className="mt-1.5 text-xs text-[#626F86]">
                {scheme === 'Basic'
                  ? 'Found in Bugasura under Profile / Account Settings → API Key. Sent as Authorization: Basic.'
                  : 'Use Bearer for OAuth access tokens generated via Bugasura OAuth.'}
              </p>
            </div>

            <button
              type="submit"
              disabled={connecting || !token.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#0C66E4] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0055CC] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <span>{connecting ? 'Verifying with Bugasura...' : 'Connect workspace'}</span>
              {!connecting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#EBECF0]" />
            <span className="text-xs text-[#626F86]">or</span>
            <div className="h-px flex-1 bg-[#EBECF0]" />
          </div>

          <button
            type="button"
            onClick={onStartSample}
            className="w-full rounded-md border border-[#CFD5DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#172B4D] transition-colors hover:bg-[#F1F2F4] cursor-pointer"
          >
            Preview with sample data
          </button>
        </section>
      </motion.div>
    </div>
  );
}
