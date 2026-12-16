import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Truck,
  User,
} from 'lucide-react';
import { registerDriver } from '../api/auth';
import type { DriverUser } from '../types/auth';

interface RegisterPageProps {
  onSuccess: (token: string, user: DriverUser) => void;
  onGoLogin: () => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onSuccess, onGoLogin }) => {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [homeBase, setHomeBase] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await registerDriver({
        username: username.trim(),
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        company_name: companyName.trim(),
        home_base: homeBase.trim(),
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setError((err as Error).message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F3F6F9] px-4 py-10">
      <div className="mx-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Clean Spotter Brand Header */}
        <div className="flex items-center gap-3 bg-[#0B3A4A] px-7 py-5 text-white">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight">Spotter RouteShield</div>
            <div className="text-[11px] font-medium text-teal-100/80">
              Create Your Driver Account
            </div>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-7">
          <h1 className="text-xl font-extrabold text-slate-900">Create Account</h1>
          <p className="mt-1 text-xs text-slate-500">
            Register to access weather-aware route planning and your driver profile.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Username *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="driver_alex"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@spotterfleet.com"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Password * (min 6 chars)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Fleet / Carrier
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Spotter Freight"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Home Base
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={homeBase}
                    onChange={(e) => setHomeBase(e.target.value)}
                    placeholder="Chicago, IL"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                  />
                </div>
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
                  Creating Account...
                </>
              ) : (
                'Create Account'
              )}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 text-xs">
            <span className="text-slate-500">Already have an account?</span>
            <button
              type="button"
              onClick={onGoLogin}
              className="font-bold text-[#0B3A4A] hover:underline"
            >
              Sign in instead →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
