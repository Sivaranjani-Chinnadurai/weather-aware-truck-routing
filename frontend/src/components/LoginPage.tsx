import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Truck, User } from 'lucide-react';
import { loginDriver } from '../api/auth';
import type { DriverUser } from '../types/auth';

interface LoginPageProps {
  onSuccess: (token: string, user: DriverUser) => void;
  onGoRegister: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onGoRegister }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await loginDriver(identifier.trim(), password);
      onSuccess(res.token, res.user);
    } catch (err) {
      setError((err as Error).message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F3F6F9] px-4 py-10">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Clean Spotter Brand Header */}
        <div className="flex items-center gap-3 bg-[#0B3A4A] px-7 py-5 text-white">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight">Spotter RouteShield</div>
            <div className="text-[11px] font-medium text-teal-100/80">
              Weather-Aware Truck Routing
            </div>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-7">
          <h1 className="text-xl font-extrabold text-slate-900">Sign In</h1>
          <p className="mt-1 text-xs text-slate-500">
            Enter your username or email to access the dispatch map.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Username or Email
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="driver_alex or alex@fleet.com"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 outline-none transition focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B3A4A] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-[#0B3A4A]/20 transition hover:bg-[#082B37] disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 text-xs">
            <span className="text-slate-500">New to RouteShield?</span>
            <button
              type="button"
              onClick={onGoRegister}
              className="font-bold text-[#0B3A4A] hover:underline"
            >
              Create Account →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
