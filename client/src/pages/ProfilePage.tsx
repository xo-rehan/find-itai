import React, { useEffect, useState } from 'react';
import { LogOut, Save, Shield } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { UserProfile } from '../types';

export function ProfilePage() {
  const { profile, refreshProfile, logout } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(profile?.name ?? '');
  const [institution, setInstitution] = useState(profile?.institution ?? '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL ?? '');
  const [inApp, setInApp] = useState(profile?.contactPreferences?.inApp ?? true);
  const [emailAlerts, setEmailAlerts] = useState(
    profile?.contactPreferences?.email ?? true
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setInstitution(profile.institution ?? '');
      setPhotoURL(profile.photoURL ?? '');
      setInApp(profile.contactPreferences?.inApp ?? true);
      setEmailAlerts(profile.contactPreferences?.email ?? true);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      showToast({
        title: 'Invalid name',
        message: 'Name must be at least 2 characters.',
        variant: 'error'
      });
      return;
    }

    setSaving(true);
    try {
      await apiRequest<UserProfile>('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          institution: institution.trim(),
          photoURL: photoURL.trim(),
          contactPreferences: { inApp, email: emailAlerts }
        })
      });
      await refreshProfile();
      showToast({ title: 'Profile updated', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Save failed',
        message: err instanceof Error ? err.message : 'Unable to save profile.',
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout
      title="User Profile"
      subtitle="Manage your campus identity, contact preferences, and account session"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prof-email" className="block text-sm font-medium text-slate-700">
                  Email (Managed by Firebase Auth)
                </label>
                <input
                  id="prof-email"
                  type="email"
                  disabled
                  value={profile?.email ?? ''}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-inst" className="block text-sm font-medium text-slate-700">
                  Institution / Campus
                </label>
                <input
                  id="prof-inst"
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="University / Event Organization"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prof-photo" className="block text-sm font-medium text-slate-700">
                  Profile Photo URL (optional)
                </label>
                <input
                  id="prof-photo"
                  type="url"
                  value={photoURL}
                  onChange={(e) => setPhotoURL(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-800">Notification Preferences</p>
              <div className="mt-3 flex flex-wrap gap-6 text-sm text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={inApp}
                    onChange={(e) => setInApp(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-electric-600"
                  />
                  In-app match &amp; verification alerts
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-electric-600"
                  />
                  Email recovery notifications
                </label>
              </div>
            </div>

            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
              Save Profile Settings
            </Button>
          </form>
        </Card>

        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center gap-3">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.name}
                  className="h-14 w-14 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-lg font-bold text-white">
                  {(profile?.name || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="font-bold text-navy-900">{profile?.name}</h2>
                <p className="text-xs text-slate-500">{profile?.institution || 'Campus Member'}</p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Shield className="h-4 w-4 text-electric-600" />
                Account Role: {(profile?.role ?? 'user').toUpperCase()}
              </p>
              <p className="mt-1">
                Private contact details and email addresses are never exposed publicly to
                other platform users.
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            className="mt-6 w-full"
            icon={<LogOut className="h-4 w-4" />}
            onClick={logout}
          >
            Sign Out
          </Button>
        </Card>
      </div>
    </AppLayout>
  );
}
