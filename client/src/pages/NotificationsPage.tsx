import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { NotificationRecord } from '../types';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<NotificationRecord[]>('/notifications?limit=60');
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markRead = async (id: string) => {
    try {
      const updated = await apiRequest<NotificationRecord>(`/notifications/${id}/read`, {
        method: 'PATCH'
      });
      setItems((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Unable to mark notification read.',
        variant: 'error'
      });
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      showToast({ title: 'All notifications marked as read', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Action failed',
        message: err instanceof Error ? err.message : 'Could not update notifications.',
        variant: 'error'
      });
    }
  };

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <AppLayout
      title="Notifications"
      subtitle="Stay updated on potential matches, verification checks, and recovery progress"
    >
      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm text-slate-600">
          {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
        </p>
        {unreadCount > 0 && (
          <Button
            size="sm"
            variant="outline"
            icon={<CheckCheck className="h-4 w-4" />}
            onClick={markAllRead}
          >
            Mark all as read
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadNotifications} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="No notifications yet"
          description="Our Notification Agent will alert you here whenever a match or verification event occurs."
        />
      ) : (
        <div className="space-y-3">
          {items.map((note) => (
            <Card
              key={note.id}
              className={`p-5 transition ${
                note.isRead ? 'bg-white' : 'border-electric-300 bg-electric-50/40'
              }`}
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-navy-900">{note.title}</h2>
                    {!note.isRead && (
                      <span className="rounded-full bg-electric-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{note.message}</p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {new Date(note.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {note.relatedMatchId && (
                    <Link to={`/verifications/${note.relatedMatchId}`}>
                      <Button size="sm" variant="outline">
                        Open Match
                      </Button>
                    </Link>
                  )}
                  {!note.isRead && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Check className="h-4 w-4" />}
                      onClick={() => markRead(note.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
