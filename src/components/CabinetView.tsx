import React, { useEffect, useState } from 'react';
import { Bell, Check, Edit3, FileText, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  IssueCategory,
  IssueRecord,
  IssueStatus,
  NotificationItem,
} from '../types/qalafix.ts';
import {
  formatDateRu,
  STATUS_DOT_COLOR,
  STATUS_TEXT_COLOR,
} from '../utils/issueStyles.ts';

export const CabinetView: React.FC = () => {
  const {
    t,
    user,
    setAuthModalOpen,
    setSelectedIssueId,
    setReportModalOpen,
    apiFetch,
    addToast,
    refreshIssues,
  } = useApp();

  const [tab, setTab] = useState<'issues' | 'subscriptions' | 'notifications'>('issues');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [myIssues, setMyIssues] = useState<IssueRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<IssueRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [editingIssue, setEditingIssue] = useState<IssueRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<IssueCategory>('roads');
  const [editAddress, setEditAddress] = useState('');

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [issRes, subRes, notifRes] = await Promise.all([
        apiFetch('/api/my/issues'),
        apiFetch('/api/my/subscriptions'),
        apiFetch('/api/my/notifications'),
      ]);
      if (issRes.ok) {
        const d = await issRes.json();
        setMyIssues(d.issues || []);
      }
      if (subRes.ok) {
        const d = await subRes.json();
        setSubscriptions(d.issues || []);
      }
      if (notifRes.ok) {
        const d = await notifRes.json();
        setNotifications(d.notifications || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-950">
          {t.cabinet.title}
        </h1>
        <p className="text-sm text-slate-600">{t.issue.loginToInteract}</p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl cursor-pointer"
        >
          {t.nav.login}
        </button>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read_status).length;
  const filteredMyIssues = myIssues.filter((i) =>
    statusFilter === 'all' ? true : i.status === statusFilter
  );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIssue) return;
    const res = await apiFetch(`/api/issues/${editingIssue.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: editTitle,
        description: editDescription,
        category: editCategory,
        address: editAddress,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      addToast(data.error || t.common.errorGeneric, 'error');
      return;
    }
    addToast('Обращение обновлено', 'success');
    setEditingIssue(null);
    loadData();
    refreshIssues();
  };

  const markAllRead = async () => {
    const res = await apiFetch('/api/my/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const data = await res.json();
      setNotifications(data.notifications || []);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-950">
            {t.cabinet.title}
          </h1>
          <p className="text-sm text-slate-600">
            {user.name} · {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReportModalOpen(true)}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          <span>{t.nav.report}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('issues')}
          className={`px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
            tab === 'issues'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {t.cabinet.tabMyIssues} ({myIssues.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('subscriptions')}
          className={`px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
            tab === 'subscriptions'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {t.cabinet.tabSubscriptions} ({subscriptions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer ${
            tab === 'notifications'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>
            {t.cabinet.tabNotifications}
            {unreadCount > 0 ? ` (${unreadCount})` : ''}
          </span>
        </button>
      </div>

      {/* My Issues Tab */}
      {tab === 'issues' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              ['all', 'detected', 'under_review', 'accepted', 'in_progress', 'resolved'] as (
                | IssueStatus
                | 'all'
              )[]
            ).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  statusFilter === s
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {t.statuses[s]}
              </button>
            ))}
          </div>

          {editingIssue && (
            <form
              onSubmit={handleSaveEdit}
              className="bg-white border border-teal-300 rounded-2xl p-5 space-y-3"
            >
              <div className="text-sm font-bold text-slate-900">
                Редактирование #{editingIssue.id}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as IssueCategory)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  {(
                    [
                      'roads',
                      'lighting',
                      'sidewalks',
                      'cleanliness',
                      'safety',
                      'public_spaces',
                      'other',
                    ] as IssueCategory[]
                  ).map((c) => (
                    <option key={c} value={c}>
                      {t.categories[c]}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingIssue(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-xl cursor-pointer"
                >
                  {t.common.save}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {t.common.loading}
            </div>
          ) : filteredMyIssues.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-600">{t.cabinet.emptyIssues}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMyIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {t.categories[issue.category]} · {issue.city}
                    </span>
                    <span className="font-mono">{formatDateRu(issue.created_at)}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {issue.title}
                  </h3>
                  <p className="text-xs text-slate-600">{issue.address}</p>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${STATUS_TEXT_COLOR[issue.status]}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${STATUS_DOT_COLOR[issue.status]}`}
                      />
                      {t.statuses[issue.status]}
                    </span>

                    <div className="flex items-center gap-2">
                      {issue.status === 'detected' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIssue(issue);
                            setEditTitle(issue.title);
                            setEditDescription(issue.description);
                            setEditCategory(issue.category);
                            setEditAddress(issue.address);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{t.cabinet.editBtn}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedIssueId(issue.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded-lg cursor-pointer"
                      >
                        {t.home.viewDetails}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Subscriptions Tab */}
      {tab === 'subscriptions' && (
        <div>
          {subscriptions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              {t.cabinet.emptySubscriptions}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subscriptions.map((issue) => (
                <div
                  key={issue.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">
                      #{issue.id} · {t.categories[issue.category]}
                    </div>
                    <div className="font-semibold text-sm text-slate-900">
                      {issue.title}
                    </div>
                    <div className={`text-xs font-semibold ${STATUS_TEXT_COLOR[issue.status]}`}>
                      {t.statuses[issue.status]}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedIssueId(issue.id)}
                    className="px-3 py-2 text-xs font-semibold text-teal-700 bg-teal-50 rounded-xl shrink-0 cursor-pointer"
                  >
                    {t.home.viewDetails}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Notifications Tab */}
      {tab === 'notifications' && (
        <div className="space-y-3">
          {notifications.length > 0 && unreadCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={markAllRead}
                className="px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t.cabinet.markAllRead}</span>
              </button>
            </div>
          )}

          {notifications.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              {t.cabinet.emptyNotifications}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 flex items-center justify-between gap-4 ${
                    n.read_status ? 'opacity-70' : 'bg-teal-50/30'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="text-sm text-slate-900">{n.text}</div>
                    <div className="text-xs font-mono text-slate-500">
                      {formatDateRu(n.created_at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedIssueId(n.issue_id)}
                    className="px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded-lg shrink-0 cursor-pointer"
                  >
                    #{n.issue_id}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
