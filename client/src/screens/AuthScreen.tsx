import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, Server, Wifi, XCircle } from 'lucide-react';
import { api, getServerUrl, isNativePlatform, normalizeServerUrl, setServerUrl, setToken } from '../lib/api';
import type { User } from '../types';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated, onToast }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [serverOpen, setServerOpen] = useState(isNativePlatform());
  const [serverInput, setServerInput] = useState(getServerUrl());
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleTestConnection = async () => {
    setTestState('testing');
    setTestMessage('');
    const normalized = normalizeServerUrl(serverInput);
    try {
      const res = await api.testHealth(normalized);
      if (res.ok) {
        await setServerUrl(normalized);
        setServerInput(normalized);
        setTestState('ok');
        setTestMessage(`Bağlandı! ${res.app || 'koftoro'} v${res.version || '1.0.0'}`);
        onToast('Sunucu bağlantısı başarılı', normalized || 'Aynı kaynak (web)', 'success');
      } else {
        setTestState('error');
        setTestMessage('Sunucu beklenmeyen bir yanıt verdi.');
      }
    } catch (err) {
      setTestState('error');
      setTestMessage(err instanceof Error ? err.message : 'Bağlantı başarısız.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalized = normalizeServerUrl(serverInput);
    await setServerUrl(normalized);

    if (mode === 'login') {
      if (!identifier.trim() || !password) {
        setError('Kullanıcı adı/e-posta ve şifre gerekli.');
        return;
      }
    } else {
      if (!displayName.trim() || !username.trim() || !email.trim() || password.length < 6) {
        setError('Tüm alanları doldur (şifre en az 6 karakter).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ identifier: identifier.trim(), password })
          : await api.register({
              email: email.trim(),
              username: username.trim(),
              password,
              displayName: displayName.trim(),
            });
      await setToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full w-full bg-[#0f1114] px-5 py-8 pt-safe pb-safe flex flex-col justify-center">
      <div className="mx-auto w-full max-w-sm">
        {/* Brand header */}
        <div className="mb-7 flex flex-col items-center text-center">
          <div
            className="mb-4 flex h-16 w-16 items-center justify-center rounded-full"
            style={{
              background: 'radial-gradient(circle at 30% 25%, #3cd8a4, #14b886)',
              boxShadow: '0 0 0 5px rgba(20,195,142,0.16), 0 10px 28px rgba(20,195,142,0.3)',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="#082218" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Koftoro</h1>
          <p className="mt-1 text-sm text-[#9aa1ad]">Alışkanlıklarını ve rutinlerini nazikçe inşa et.</p>
        </div>

        {/* Auth card */}
        <div className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-5 shadow-2xl">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-[#111317] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-[#14c38e] text-white' : 'text-[#9aa1ad] hover:text-white'
              }`}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-[#14c38e] text-white' : 'text-[#9aa1ad] hover:text-white'
              }`}
            >
              Kayıt Ol
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'login' ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#b4bac4]">E-posta veya kullanıcı adı</label>
                <input
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="ornek@mail.com"
                  className="w-full rounded-xl border border-[#2f3540] bg-[#111317] px-3.5 py-3 text-sm text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#b4bac4]">Ad Soyad</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Örn: Ahmet Yılmaz"
                    className="w-full rounded-xl border border-[#2f3540] bg-[#111317] px-3.5 py-3 text-sm text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#b4bac4]">Kullanıcı adı</label>
                  <input
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ahmet"
                    className="w-full rounded-xl border border-[#2f3540] bg-[#111317] px-3.5 py-3 text-sm text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#b4bac4]">E-posta</label>
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ornek@mail.com"
                    className="w-full rounded-xl border border-[#2f3540] bg-[#111317] px-3.5 py-3 text-sm text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#b4bac4]">Şifre</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#2f3540] bg-[#111317] px-3.5 py-3 pr-10 text-sm text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6e7582] hover:text-white"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#fca5a5]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#14c38e] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#14c38e]/20 transition hover:bg-[#10b981] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}
            </button>
          </form>
        </div>

        {/* Server connection panel */}
        <div className="mt-4 rounded-2xl border border-[#262a31] bg-[#15181d] overflow-hidden">
          <button
            type="button"
            onClick={() => setServerOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-[#b4bac4] hover:text-white"
          >
            <span className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#14c38e]" />
              Sunucu Adresi
            </span>
            <span className="truncate max-w-[160px] text-[11px] font-normal text-[#6e7582]">
              {serverInput || 'Aynı kaynak (Varsayılan)'}
            </span>
          </button>

          {serverOpen && (
            <div className="border-t border-[#22262d] px-4 py-3 space-y-2.5">
              <p className="text-[11px] leading-relaxed text-[#6e7582]">
                Kendi barındırdığın Koftoro sunucusunun adresini gir (ör.{' '}
                <span className="text-[#9aa1ad]">http://192.168.1.25:3000</span>). Web için boş bırakabilirsin.
              </p>
              <input
                type="url"
                value={serverInput}
                onChange={(e) => {
                  setServerInput(e.target.value);
                  setTestState('idle');
                }}
                placeholder="http://192.168.1.25:3000"
                className="w-full rounded-xl border border-[#2f3540] bg-[#0f1114] px-3 py-2.5 text-xs text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testState === 'testing'}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2f3540] bg-[#1b1e23] py-2.5 text-xs font-semibold text-white transition hover:border-[#14c38e]/60"
              >
                {testState === 'testing' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14c38e]" />
                ) : (
                  <Wifi className="h-3.5 w-3.5 text-[#14c38e]" />
                )}
                Sunucu Bağlantısını Test Et
              </button>
              {testMessage && (
                <div
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${
                    testState === 'ok'
                      ? 'bg-[#14c38e]/12 text-[#72f5cb]'
                      : 'bg-[#ef4444]/12 text-[#fca5a5]'
                  }`}
                >
                  {testState === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{testMessage}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
