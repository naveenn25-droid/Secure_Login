import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Lock,
  Smartphone,
  History,
  Trash2,
  QrCode,
  CheckCircle2,
  Copy,
  AlertCircle,
  Clock,
  User,
  Monitor,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';

interface Session {
  id: string;
  familyId: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
}

interface AuditLog {
  id: string;
  eventType: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export const Dashboard: React.FC = () => {
  const { user, fetchCurrentUser } = useAuth();

  // Tabs / Active sub-sections
  const [sessions, setSessions] = useState<Session[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [passLoading, setPassLoading] = useState(false);

  // MFA Modal state
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaQrCode, setMfaQrCode] = useState<string | null>(null);
  const [mfaTokenInput, setMfaTokenInput] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [disablePasswordInput, setDisablePasswordInput] = useState('');

  // Resend verification state
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [resendToken, setResendToken] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);

  const handleResendVerification = async () => {
    setResendLoading(true);
    setResendMsg(null);
    try {
      const res = await api.post('/auth/resend-verification');
      setResendMsg(res.data.message);
      if (res.data.verificationTokenRaw) {
        setResendToken(res.data.verificationTokenRaw);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to resend verification link');
    } finally {
      setResendLoading(false);
    }
  };

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await api.get('/auth/sessions');
      setSessions(res.data.sessions);
    } catch (err) {
      console.error('Failed to load sessions', err);
    } finally {
      setLoadingSessions(false);
    }
  };

  const loadAuditLogs = async () => {
    setLoadingAudit(true);
    try {
      const res = await api.get('/auth/audit-logs');
      setAuditLogs(res.data.logs);
    } catch (err) {
      console.error('Failed to load audit logs', err);
    } finally {
      setLoadingAudit(false);
    }
  };

  useEffect(() => {
    loadSessions();
    loadAuditLogs();
  }, []);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await api.delete(`/auth/sessions/${sessionId}`);
      await loadSessions();
    } catch (err) {
      alert('Failed to revoke session');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);
    setPassLoading(true);

    try {
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setPassSuccess(res.data.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      if (err.response?.data?.errors) {
        setPassError(err.response.data.errors.map((e: any) => e.message).join(', '));
      } else {
        setPassError(err.response?.data?.message || 'Password change failed.');
      }
    } finally {
      setPassLoading(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaError(null);
    setMfaLoading(true);
    try {
      const res = await api.post('/auth/mfa/setup');
      setMfaSecret(res.data.secret);
      setMfaQrCode(res.data.qrCodeUrl);
      setMfaModalOpen(true);
    } catch (err) {
      alert('Failed to initialize MFA setup');
    } finally {
      setMfaLoading(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    setMfaLoading(true);

    try {
      const res = await api.post('/auth/mfa/enable', {
        tempSecret: mfaSecret,
        token: mfaTokenInput,
      });
      setRecoveryCodes(res.data.recoveryCodes);
      await fetchCurrentUser();
    } catch (err: any) {
      setMfaError(err.response?.data?.message || 'Failed to enable MFA');
    } finally {
      setMfaLoading(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    setMfaLoading(true);

    try {
      await api.post('/auth/mfa/disable', {
        password: disablePasswordInput,
      });
      setDisablePasswordInput('');
      setMfaModalOpen(false);
      await fetchCurrentUser();
    } catch (err: any) {
      setMfaError(err.response?.data?.message || 'Failed to disable MFA');
    } finally {
      setMfaLoading(false);
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header Profile Section */}
      <div className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <User className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-2xl font-bold text-white tracking-tight">{user.username}</h1>
              {user.emailVerified ? (
                <span className="px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold rounded-full flex items-center space-x-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold rounded-full flex items-center space-x-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Unverified</span>
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400 mt-1">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user.mfaEnabled ? (
            <button
              onClick={() => { setMfaError(null); setMfaModalOpen(true); }}
              className="px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 font-medium text-sm rounded-xl transition flex items-center space-x-2"
            >
              <Smartphone className="w-4 h-4" />
              <span>MFA Enabled</span>
            </button>
          ) : (
            <button
              onClick={handleStartMfaSetup}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm rounded-xl shadow-lg shadow-indigo-600/20 transition flex items-center space-x-2"
            >
              <Smartphone className="w-4 h-4" />
              <span>Enable MFA (TOTP)</span>
            </button>
          )}
        </div>
      </div>

      {/* Unverified Email Warning Banner */}
      {!user.emailVerified && (
        <div className="p-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <ShieldAlert className="w-6 h-6 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-amber-300 text-sm">Action Required: Email Address Unverified</h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Your email <span className="font-semibold text-white">{user.email}</span> has not been verified yet.
              </p>
              {resendMsg && <p className="text-xs text-emerald-400 font-semibold mt-1">{resendMsg}</p>}
              {resendToken && (
                <div className="mt-2 text-left bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-1">DEV DEMO Verification Link:</span>
                  <a
                    href={`/verify-email?token=${resendToken}`}
                    className="text-xs text-indigo-400 underline font-mono break-all"
                  >
                    Click to Verify Email Now
                  </a>
                </div>
              )}
            </div>
          </div>
          <button
            onClick={handleResendVerification}
            disabled={resendLoading}
            className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-semibold rounded-xl transition flex-shrink-0 disabled:opacity-50"
          >
            {resendLoading ? 'Generating Link...' : 'Get Verification Link'}
          </button>
        </div>
      )}

      {/* Main Grid Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Change Password Card */}
        <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center space-x-3 text-white font-bold text-lg border-b border-slate-800 pb-3">
            <Lock className="w-5 h-5 text-indigo-400" />
            <h2>Change Password</h2>
          </div>

          {passError && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{passError}</span>
            </div>
          )}

          {passSuccess && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{passSuccess}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full glass-input px-3.5 py-2 rounded-xl text-sm text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full glass-input px-3.5 py-2 rounded-xl text-sm text-white focus:outline-none"
              />
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <button
              type="submit"
              disabled={passLoading}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-sm transition disabled:opacity-50"
            >
              {passLoading ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Active Sessions Card */}
        <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-3 text-white font-bold text-lg">
              <Monitor className="w-5 h-5 text-indigo-400" />
              <h2>Active Sessions</h2>
            </div>
            <span className="text-xs text-slate-400">{sessions.length} active</span>
          </div>

          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="p-3.5 bg-slate-900/60 rounded-xl border border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-200 truncate max-w-[200px]">
                    {session.userAgent || 'Unknown Device'}
                  </div>
                  <div className="text-slate-400 mt-0.5">
                    IP: <span className="font-mono text-slate-300">{session.ipAddress || '127.0.0.1'}</span> • Created:{' '}
                    {new Date(session.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <button
                  onClick={() => handleRevokeSession(session.id)}
                  className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition"
                  title="Revoke session"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Security Audit Log Timeline */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-3 text-white font-bold text-lg">
            <History className="w-5 h-5 text-indigo-400" />
            <h2>Security Audit Log</h2>
          </div>
          <span className="text-xs text-slate-400">Last 50 events</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-3 rounded-l-lg">Event</th>
                <th className="py-2.5 px-3">IP Address</th>
                <th className="py-2.5 px-3">User Agent</th>
                <th className="py-2.5 px-3 rounded-r-lg">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-900/40">
                  <td className="py-2.5 px-3 font-semibold text-indigo-300">{log.eventType}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-400">{log.ip || '127.0.0.1'}</td>
                  <td className="py-2.5 px-3 text-slate-400 truncate max-w-[250px]">{log.userAgent || 'N/A'}</td>
                  <td className="py-2.5 px-3 text-slate-400">{new Date(log.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MFA Modal */}
      {mfaModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel p-6 sm:p-8 rounded-2xl max-w-md w-full border border-slate-800 shadow-2xl relative">
            <h3 className="text-xl font-bold text-white mb-2">
              {user.mfaEnabled ? 'Manage Multi-Factor Authentication' : 'Setup Two-Factor Authentication'}
            </h3>

            {mfaError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">
                {mfaError}
              </div>
            )}

            {!user.mfaEnabled && !recoveryCodes && mfaQrCode && (
              <form onSubmit={handleEnableMfa} className="space-y-4 text-center">
                <p className="text-xs text-slate-300">
                  Scan this QR code using Google Authenticator or Authy, then enter the generated 6-digit code.
                </p>
                <div className="p-3 bg-white rounded-xl inline-block mx-auto">
                  <img src={mfaQrCode} alt="TOTP QR Code" className="w-44 h-44" />
                </div>
                <div>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    value={mfaTokenInput}
                    onChange={(e) => setMfaTokenInput(e.target.value)}
                    placeholder="123456"
                    className="w-full glass-input text-center text-lg font-mono tracking-widest px-4 py-2 rounded-xl text-white focus:outline-none"
                  />
                </div>
                <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setMfaModalOpen(false)}
                    className="w-1/2 py-2.5 bg-slate-800 text-slate-300 text-sm font-medium rounded-xl hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={mfaLoading}
                    className="w-1/2 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-500"
                  >
                    Enable MFA
                  </button>
                </div>
              </form>
            )}

            {recoveryCodes && (
              <div className="space-y-4">
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300">
                  Save these single-use recovery codes in a safe place. They will only be shown once!
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs bg-slate-900 p-3 rounded-xl border border-slate-800 text-indigo-300">
                  {recoveryCodes.map((code, idx) => (
                    <div key={idx} className="p-1 text-center bg-slate-950 rounded">{code}</div>
                  ))}
                </div>
                <button
                  onClick={() => { setRecoveryCodes(null); setMfaModalOpen(false); }}
                  className="w-full py-2.5 bg-indigo-600 text-white font-medium rounded-xl text-sm"
                >
                  I Have Saved My Recovery Codes
                </button>
              </div>
            )}

            {user.mfaEnabled && !recoveryCodes && (
              <form onSubmit={handleDisableMfa} className="space-y-4">
                <p className="text-xs text-slate-300">
                  To disable MFA on your account, please enter your account password to confirm.
                </p>
                <input
                  type="password"
                  required
                  value={disablePasswordInput}
                  onChange={(e) => setDisablePasswordInput(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full glass-input px-3.5 py-2 rounded-xl text-sm text-white focus:outline-none"
                />
                <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setMfaModalOpen(false)}
                    className="w-1/2 py-2.5 bg-slate-800 text-slate-300 text-sm font-medium rounded-xl hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={mfaLoading}
                    className="w-1/2 py-2.5 bg-red-600 text-white text-sm font-medium rounded-xl hover:bg-red-500"
                  >
                    Disable MFA
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
