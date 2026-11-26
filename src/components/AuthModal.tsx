import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, setSession, t, addToast } = useApp();
  const [tab, setTab] = useState<'login' | 'register' | 'admin'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminEmail, setAdminEmail] = useState('admin@qalafix.kz');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminStatus, setAdminStatus] = useState<{
    configuredViaEnv: boolean;
    claimed: boolean;
  }>({ configuredViaEnv: false, claimed: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authModalOpen) return;
    setError('');
    fetch('/api/auth/admin-status')
      .then((r) => r.json())
      .then((d) => setAdminStatus(d))
      .catch(() => {});
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const isAdminInitialized = adminStatus.configuredViaEnv || adminStatus.claimed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let endpoint = '/api/auth/login';
      let payload: Record<string, string> = { email, password };

      if (tab === 'register') {
        endpoint = '/api/auth/register';
        payload = { name, email, password };
      } else if (tab === 'admin') {
        if (!isAdminInitialized) {
          endpoint = '/api/auth/admin-claim';
          payload = {
            name: name || 'Администратор QalaFix',
            email: adminEmail,
            passcode: adminPasscode,
          };
        } else {
          endpoint = '/api/auth/admin-login';
          payload = { email: adminEmail, passcode: adminPasscode };
        }
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || t.common.errorGeneric);
        return;
      }

      setSession(data.user, data.token);
      addToast(`${data.user.name} — ${data.user.role === 'admin' ? 'Admin' : 'Resident'}`, 'success');
      setAuthModalOpen(false);
      setPassword('');
      setAdminPasscode('');
    } catch {
      setError(t.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <span className="font-display font-bold text-slate-900 text-lg">
            {t.brand}
          </span>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
              }}
              className={`py-2 rounded-lg transition-colors cursor-pointer ${
                tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`py-2 rounded-lg transition-colors cursor-pointer ${
                tab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.auth.registerTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('admin');
                setError('');
              }}
              className={`py-2 rounded-lg transition-colors cursor-pointer ${
                tab === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.auth.adminTab}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {error}
            </div>
          )}

          {tab === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.auth.nameLabel}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Айжан Серикова"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          )}

          {tab !== 'admin' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.auth.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="resident@example.kz"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.auth.passwordLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {!isAdminInitialized && (
                <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-700" />
                    <span>{t.auth.adminClaimTitle}</span>
                  </div>
                  <p className="text-teal-800">{t.auth.adminClaimDesc}</p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.auth.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.auth.adminPasscodeLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? t.common.loading
              : tab === 'login'
              ? t.auth.loginBtn
              : tab === 'register'
              ? t.auth.registerBtn
              : !isAdminInitialized
              ? t.auth.adminClaimBtn
              : t.auth.adminLoginBtn}
          </button>
        </form>
      </div>
    </div>
  );
};
