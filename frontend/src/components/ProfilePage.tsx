import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Navigation,
  Save,
  Trash2,
} from 'lucide-react';
import { deleteDriverTrip, updateDriverProfile } from '../api/auth';
import type { DriverUser, SavedTrip } from '../types/auth';
import { formatDuration } from '../utils/format';

interface ProfilePageProps {
  token: string;
  user: DriverUser;
  savedTrips: SavedTrip[];
  onProfileUpdated: (user: DriverUser, savedTrips: SavedTrip[]) => void;
  onDeleteTripLocally: (tripId: number) => void;
  onLoadSavedTrip: (trip: SavedTrip) => void;
  onBackToMap: () => void;
  onLogout: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  token,
  user,
  savedTrips,
  onProfileUpdated,
  onDeleteTripLocally,
  onLoadSavedTrip,
  onBackToMap,
  onLogout,
}) => {
  const [fullName, setFullName] = useState(user.full_name);
  const [email, setEmail] = useState(user.email);
  const [companyName, setCompanyName] = useState(user.company_name);
  const [cdlNumber, setCdlNumber] = useState(user.cdl_number);
  const [homeBase, setHomeBase] = useState(user.home_base);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user.full_name);
    setEmail(user.email);
    setCompanyName(user.company_name);
    setCdlNumber(user.cdl_number);
    setHomeBase(user.home_base);
  }, [user]);

  const initials = (user.full_name || user.username)
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await updateDriverProfile(token, {
        full_name: fullName.trim(),
        email: email.trim(),
        company_name: companyName.trim(),
        cdl_number: cdlNumber.trim(),
        home_base: homeBase.trim(),
      });
      onProfileUpdated(res.user, res.saved_trips);
      setSuccessMsg('Driver profile saved.');
    } catch (err) {
      setError((err as Error).message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrip = async (tripId: number) => {
    setDeletingId(tripId);
    try {
      await deleteDriverTrip(token, tripId);
      onDeleteTripLocally(tripId);
    } catch (err) {
      setError((err as Error).message || 'Failed to delete saved trip.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="custom-scrollbar flex-1 overflow-y-auto bg-[#F3F6F9] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Profile Header Card */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B3A4A] text-lg font-extrabold text-white shadow-sm">
              {initials || 'DR'}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold text-slate-900">
                  {user.full_name || user.username}
                </h1>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0B3A4A] ring-1 ring-teal-200">
                  @{user.username}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {user.company_name ? `${user.company_name} · ` : ''}
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToMap}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Route Map
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Edit Driver Profile */}
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-extrabold text-slate-900">Driver Information</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Manage your account details and fleet credentials.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <Mail className="h-3 w-3 text-slate-400" />
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <Building2 className="h-3 w-3 text-slate-400" />
                  Carrier / Fleet Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Spotter Freight"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <CreditCard className="h-3 w-3 text-slate-400" />
                  CDL Number
                </label>
                <input
                  type="text"
                  value={cdlNumber}
                  onChange={(e) => setCdlNumber(e.target.value)}
                  placeholder="CDL-A-0000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <MapPin className="h-3 w-3 text-slate-400" />
                  Home Terminal City
                </label>
                <input
                  type="text"
                  value={homeBase}
                  onChange={(e) => setHomeBase(e.target.value)}
                  placeholder="Chicago, IL"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B3A4A] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-[#0B3A4A]/20 transition hover:bg-[#082B37] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Profile Changes
            </button>
          </form>

          {/* Saved Trips Panel */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="h-4 w-4 text-[#0B3A4A]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Saved Corridors ({savedTrips.length})
                </h2>
              </div>
            </div>

            {savedTrips.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                <Navigation className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs font-semibold text-slate-600">No saved corridors yet</p>
                <p className="mt-1 max-w-xs text-[11px] text-slate-400">
                  Analyze a trip on the Route Map and click “Save” to bookmark it here.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {savedTrips.map((trip) => (
                  <div
                    key={trip.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition hover:border-slate-300"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {trip.origin_label} → {trip.destination_label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {trip.recommended_corridor || 'Best Corridor'} ·{' '}
                          <span className="font-semibold text-slate-700">
                            {trip.recommended_risk_level || 'Analyzed'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === trip.id}
                        onClick={() => handleDeleteTrip(trip.id)}
                        title="Remove saved trip"
                        className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        {deletingId === trip.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="tabular-nums mt-2 flex items-center justify-between text-[11px] text-slate-600">
                      <span>
                        {trip.distance_miles.toFixed(0)} mi · {formatDuration(trip.duration_seconds)} ·{' '}
                        {trip.load_weight_lb.toLocaleString()} lb
                      </span>
                      <button
                        type="button"
                        onClick={() => onLoadSavedTrip(trip)}
                        className="font-bold text-[#0B3A4A] hover:underline"
                      >
                        Open on Map →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
