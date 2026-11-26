import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Shield,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  DuplicateCandidate,
  IssueCategory,
  IssuePriority,
  IssueRecord,
  IssueStatus,
  UserRole,
} from '../types/qalafix.ts';
import {
  formatDateRu,
  STATUS_DOT_COLOR,
  STATUS_TEXT_COLOR,
} from '../utils/issueStyles.ts';

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
  issues_count: number;
}

export const AdminPanelView: React.FC = () => {
  const {
    t,
    user,
    issues,
    refreshIssues,
    setAuthModalOpen,
    setSelectedIssueId,
    apiFetch,
    addToast,
  } = useApp();

  const [tab, setTab] = useState<'moderation' | 'users'>('moderation');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState<IssueRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState<IssueCategory>('roads');
  const [editPriority, setEditPriority] = useState<IssuePriority>('medium');
  const [editStatus, setEditStatus] = useState<IssueStatus>('under_review');
  const [adminComment, setAdminComment] = useState('');
  const [updatePhoto, setUpdatePhoto] = useState<File | null>(null);
  const [duplicateOfId, setDuplicateOfId] = useState<string>('');
  const [nearbyDuplicates, setNearbyDuplicates] = useState<DuplicateCandidate[]>([]);
  const [saving, setSaving] = useState(false);

  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);

  const loadUsers = async () => {
    if (user?.role !== 'admin') return;
    const res = await apiFetch('/api/admin/users');
    if (res.ok) {
      const data = await res.json();
      setUsersList(data.users || []);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [user]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Shield className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-950">
          {t.admin.title}
        </h1>
        <p className="text-sm text-slate-600">{t.admin.accessDenied}</p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl cursor-pointer"
        >
          {t.nav.login}
        </button>
      </div>
    );
  }

  const selectForModeration = (issue: IssueRecord) => {
    setSelected(issue);
    setEditTitle(issue.title);
    setEditDesc(issue.description);
    setEditCategory(issue.category);
    setEditPriority(issue.priority);
    setEditStatus(issue.status);
    setDuplicateOfId(issue.duplicate_of_id ? String(issue.duplicate_of_id) : '');
    setAdminComment('');
    setUpdatePhoto(null);
    setNearbyDuplicates([]);
  };

  const handleCheckDuplicates = async () => {
    if (!selected) return;
    const res = await fetch('/api/issues/check-duplicates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: selected.latitude,
        longitude: selected.longitude,
        category: editCategory,
        title: editTitle,
        description: editDesc,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setNearbyDuplicates(
        (data.candidates || []).filter((c: DuplicateCandidate) => c.id !== selected.id)
      );
    }
  };

  const handleSaveModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const form = new FormData();
      form.append('title', editTitle);
      form.append('description', editDesc);
      form.append('category', editCategory);
      form.append('priority', editPriority);
      form.append('status', editStatus);
      form.append('comment', adminComment);
      if (duplicateOfId) form.append('duplicate_of_id', duplicateOfId);
      if (updatePhoto) form.append('photo', updatePhoto);

      const res = await apiFetch(`/api/admin/issues/${selected.id}`, {
        method: 'PATCH',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t.common.errorGeneric, 'error');
        return;
      }
      addToast(`Обращение #${selected.id} обновлено`, 'success');
      setSelected(data.issue);
      setAdminComment('');
      setUpdatePhoto(null);
      await refreshIssues();
    } finally {
      setSaving(false);
    }
  };

  const handleRoleToggle = async (target: AdminUserRow) => {
    const nextRole: UserRole = target.role === 'admin' ? 'citizen' : 'admin';
    const res = await apiFetch(`/api/admin/users/${target.id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      addToast(data.error || t.common.errorGeneric, 'error');
      return;
    }
    addToast(`${target.name} → ${nextRole}`, 'success');
    loadUsers();
  };

  const filteredIssues = issues.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (
        !`${item.id} ${item.title} ${item.address} ${item.district}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-950">
            {t.admin.title}
          </h1>
          <p className="text-sm text-slate-600">{t.admin.subtitle}</p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('moderation')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
              tab === 'moderation'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {t.admin.tabModeration} ({issues.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'users'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t.admin.tabUsers}</span>
          </button>
        </div>
      </div>

      {tab === 'moderation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по ID, названию, улице..."
                className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">{t.statuses.all}</option>
                {(
                  [
                    'detected',
                    'under_review',
                    'accepted',
                    'in_progress',
                    'resolved',
                    'rejected',
                  ] as IssueStatus[]
                ).map((s) => (
                  <option key={s} value={s}>
                    {t.statuses[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {filteredIssues.map((issue) => (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => selectForModeration(issue)}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                    selected?.id === issue.id ? 'bg-teal-50/70' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-700">
                        #{issue.id}
                      </span>
                      <span>·</span>
                      <span>{t.categories[issue.category]}</span>
                      <span>·</span>
                      <span>{issue.demo_flag ? t.common.demoTag : 'Citizen'}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {issue.title}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {issue.address}
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <div
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${STATUS_TEXT_COLOR[issue.status]}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT_COLOR[issue.status]}`}
                      />
                      {t.statuses[issue.status]}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {formatDateRu(issue.created_at)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right Moderator Inspector */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
            {!selected ? (
              <div className="py-20 text-center text-sm text-slate-500">
                Выберите обращение из списка слева для проверки и обновления статуса.
              </div>
            ) : (
              <form onSubmit={handleSaveModeration} className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    Обращение #{selected.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIssueId(selected.id)}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Открыть карточку →
                  </button>
                </div>

                {selected.images[0] && (
                  <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={selected.images[0].image_url}
                      alt={selected.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.report.titleLabel}
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.report.descriptionLabel}
                  </label>
                  <textarea
                    rows={3}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.report.categoryLabel}
                    </label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as IssueCategory)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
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
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Приоритет
                    </label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as IssuePriority)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    >
                      {(['low', 'medium', 'high', 'critical'] as IssuePriority[]).map(
                        (p) => (
                          <option key={p} value={p}>
                            {t.priorities[p]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.admin.updateStatus}
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as IssueStatus)}
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-xl bg-white"
                  >
                    {(
                      [
                        'detected',
                        'under_review',
                        'accepted',
                        'in_progress',
                        'resolved',
                        'rejected',
                      ] as IssueStatus[]
                    ).map((s) => (
                      <option key={s} value={s}>
                        {t.statuses[s]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Duplicate Check Tool */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handleCheckDuplicates}
                      className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{t.admin.checkDuplicates}</span>
                    </button>
                    {duplicateOfId && (
                      <span className="text-xs font-mono text-amber-700">
                        Дубликат #{duplicateOfId}
                      </span>
                    )}
                  </div>
                  {nearbyDuplicates.length > 0 && (
                    <div className="space-y-1">
                      {nearbyDuplicates.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDuplicateOfId(String(d.id))}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs flex justify-between cursor-pointer"
                        >
                          <span className="truncate">
                            #{d.id} · {d.title}
                          </span>
                          <span className="font-mono shrink-0 ml-2">
                            {d.distance_meters}м
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Комментарий к изменению
                  </label>
                  <textarea
                    rows={2}
                    value={adminComment}
                    onChange={(e) => setAdminComment(e.target.value)}
                    placeholder={t.admin.adminCommentPlaceholder}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.admin.updatePhotoLabel}
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setUpdatePhoto(e.target.files?.[0] || null)}
                    className="text-xs text-slate-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? t.common.loading : t.admin.saveChanges}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Users Management Tab */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">ID</th>
                  <th className="px-4 py-3 font-semibold">Имя</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Роль</th>
                  <th className="px-4 py-3 font-semibold text-right">Обращений</th>
                  <th className="px-4 py-3 font-semibold text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-500">#{u.id}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.name}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 font-semibold">
                      {u.role === 'admin' ? (
                        <span className="text-teal-700">admin</span>
                      ) : (
                        <span className="text-slate-600">citizen</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-right tabular-nums">
                      {u.issues_count}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRoleToggle(u)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        {u.role === 'admin' ? 'Сделать жителем' : 'Назначить админом'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
