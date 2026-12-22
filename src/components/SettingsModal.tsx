import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { DEFAULT_API_BASE, IS_STATIC_DEPLOYMENT } from '../lib/api';
import type { ConnectionSettings, EndpointStatus } from '../lib/types';

interface SettingsModalProps {
  open: boolean;
  settings: ConnectionSettings;
  statuses: EndpointStatus[];
  onClose: () => void;
  onSaveAndReload: (next: ConnectionSettings) => void;
  onTestConnection: (candidate: ConnectionSettings) => Promise<{ ok: boolean; message: string; status: number }>;
}

export function SettingsModal({
  open,
  settings,
  statuses,
  onClose,
  onSaveAndReload,
  onTestConnection,
}: SettingsModalProps) {
  const [draftBase, setDraftBase] = useState(settings.apiBase);
  const [draftMode, setDraftMode] = useState(settings.mode);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setDraftBase(settings.apiBase);
      setDraftMode(settings.mode);
      setTestResult(null);
    }
  }, [open, settings.apiBase, settings.mode]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await onTestConnection({ apiBase: draftBase.trim() || DEFAULT_API_BASE, mode: draftMode });
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveAndReload({
      apiBase: (draftBase.trim() || DEFAULT_API_BASE).replace(/\/+$/, ''),
      mode: draftMode,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div
        className="w-full max-w-[580px] bg-white border border-[#C6CDD5] flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Data source settings"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DDE1E6]">
          <div>
            <h2 className="text-base font-semibold text-[#14191F]">Backend API Data Source</h2>
            <p className="text-xs text-[#66707C] mt-0.5">
              Read-only connection · No Strava OAuth, webhooks, or sync calls
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#46505C] hover:text-[#14191F] hover:bg-[#F0F2F4]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-5 ledger-scroll">
          <div>
            <label className="block text-xs font-medium text-[#14191F]">Backend API Base URL (HTTPS)</label>
            <input
              type="url"
              required
              value={draftBase}
              onChange={(e) => setDraftBase(e.target.value)}
              placeholder={DEFAULT_API_BASE}
              className="mt-1.5 w-full border border-[#C6CDD5] bg-white px-3 py-2 text-sm font-num focus:outline-none focus:border-[#1C4E78]"
            />
            <p className="mt-1 text-[11px] text-[#66707C]">
              Default: {DEFAULT_API_BASE}. Stored locally in your browser.
            </p>
          </div>

          <div>
            <div className="text-xs font-medium text-[#14191F] mb-2">Request Mode</div>
            <div className={`grid grid-cols-1 gap-3 ${IS_STATIC_DEPLOYMENT ? '' : 'sm:grid-cols-2'}`}>
              {!IS_STATIC_DEPLOYMENT && (
                <label
                  className={`border p-3 cursor-pointer text-xs ${
                    draftMode === 'proxy' ? 'border-[#1C4E78] bg-[#F0F4F8]' : 'border-[#DDE1E6] bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-[#14191F]">
                    <input
                      type="radio"
                      name="connMode"
                      checked={draftMode === 'proxy'}
                      onChange={() => setDraftMode('proxy')}
                      className="accent-[#1C4E78]"
                    />
                    Server Proxy (Recommended)
                  </div>
                  <p className="mt-1 text-[#66707C]">
                    Routes GET requests through the local server to avoid browser CORS blocks.
                  </p>
                </label>
              )}

              <label
                className={`border p-3 cursor-pointer text-xs ${
                  draftMode === 'direct' ? 'border-[#1C4E78] bg-[#F0F4F8]' : 'border-[#DDE1E6] bg-white'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-[#14191F]">
                  <input
                    type="radio"
                    name="connMode"
                    checked={draftMode === 'direct'}
                    onChange={() => setDraftMode('direct')}
                    className="accent-[#1C4E78]"
                  />
                  Direct Browser Fetch
                </div>
                <p className="mt-1 text-[#66707C]">
                  {IS_STATIC_DEPLOYMENT
                    ? 'GitHub Pages is static, so requests go directly to the configured API.'
                    : 'Calls the API directly from your browser. Requires CORS headers on the backend.'}
                </p>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#C6CDD5] text-[#14191F] bg-white hover:bg-[#F0F2F4] disabled:opacity-60"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Test Connection
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#14191F] hover:bg-[#2A333D]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Save &amp; Reload All
            </button>
          </div>

          {testResult && (
            <div
              className={`border px-3.5 py-2 text-xs ${
                testResult.ok
                  ? 'border-[#B8D6C8] bg-[#EBF4F0] text-[#1B5E47]'
                  : 'border-[#D8B4B4] bg-[#F7ECEC] text-[#962E2E]'
              }`}
            >
              {testResult.message}
            </div>
          )}

          {/* Read-only Endpoint Diagnostics Table */}
          <div>
            <h3 className="text-xs font-semibold text-[#14191F] mb-2">Read-Only Endpoint Diagnostics</h3>
            <div className="border border-[#DDE1E6] divide-y divide-[#ECEFF2] text-xs">
              {statuses.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-num text-[#14191F] truncate">{s.path}</div>
                    {s.state === 'error' && s.message && (
                      <div className="text-[11px] text-[#962E2E] truncate">{s.message}</div>
                    )}
                  </div>
                  <div
                    className={`font-num shrink-0 font-medium ${
                      s.state === 'ok'
                        ? 'text-[#1B5E47]'
                        : s.state === 'error'
                          ? 'text-[#962E2E]'
                          : s.state === 'loading'
                            ? 'text-[#1C4E78]'
                            : 'text-[#66707C]'
                    }`}
                  >
                    {s.state === 'ok'
                      ? `OK${s.recordCount !== undefined ? ` (${s.recordCount})` : ''}`
                      : s.state === 'loading'
                        ? 'Loading…'
                        : s.state === 'error'
                          ? `Error${s.httpStatus ? ` ${s.httpStatus}` : ''}`
                          : 'Idle'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
