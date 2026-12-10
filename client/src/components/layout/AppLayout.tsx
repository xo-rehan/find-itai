import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  FileSearch,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  UserCircle,
  X
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest } from '../../lib/api';
import { NotificationRecord } from '../../types';
import { BrandLogo } from './Navbar';

export function AppLayout({
  title,
  subtitle,
  children
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    apiRequest<NotificationRecord[]>('/notifications?limit=25')
      .then((list) => {
        if (active) setUnreadCount(list.filter((n) => !n.isRead).length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/report-lost', label: 'Report Lost Item', icon: FileSearch },
    { to: '/report-found', label: 'Report Found Item', icon: PackageCheck },
    { to: '/matches', label: 'AI Matches', icon: Sparkles },
    { to: '/my-reports', label: 'My Reports', icon: FolderKanban },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined
    },
    { to: '/profile', label: 'Profile', icon: UserCircle }
  ];

  if (profile?.role === 'admin') {
    navItems.push({
      to: '/admin',
      label: 'Admin Console',
      icon: ShieldAlert
    });
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex items-center justify-between border-b border-navy-700/80 px-5 py-4">
        <BrandLogo dark />
        <button
          type="button"
          aria-label="Close navigation drawer"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-navy-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-electric-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>

      <div className="border-t border-navy-700/80 p-4">
        <div className="mb-3 rounded-xl bg-navy-800/80 p-3">
          <p className="truncate text-sm font-semibold text-white">
            {profile?.name ?? 'Campus Member'}
          </p>
          <p className="truncate text-xs text-slate-400">{profile?.email}</p>
          <span className="mt-1.5 inline-block rounded-md bg-navy-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-electric-100">
            {profile?.role ?? 'user'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy-700 px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-navy-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className="hidden w-64 shrink-0 lg:block"
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-navy-900 sm:text-xl">
                {title}
              </h1>
              {subtitle && (
                <p className="truncate text-xs text-slate-500 sm:text-sm">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/report-lost"
              className="hidden items-center gap-1.5 rounded-xl bg-electric-600 px-3 py-2 text-xs font-semibold text-white hover:bg-electric-700 sm:inline-flex"
            >
              <PlusCircle className="h-4 w-4" />
              Report Lost
            </Link>
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
