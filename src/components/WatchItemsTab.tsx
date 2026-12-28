import { useState, type FormEvent } from 'react';
import type { WatchItem, WatchSeverity, WatchStatus } from '../model/index.ts';
import type { CreateWatchInput, PatchWatchInput } from '../lib/api.ts';
import { todayIsoLocal } from '../lib/format.ts';

interface WatchItemsTabProps {
  watchItems: readonly WatchItem[];
  onCreate: (input: CreateWatchInput) => Promise<void>;
  onUpdate: (id: string, input: PatchWatchInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type StatusFilter = 'active' | 'resolved' | 'all';

function severityPill(severity: WatchSeverity): string {
  switch (severity) {
    case 'high':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'medium':
      return 'bg-amber-100 text-amber-900 border-amber-200';
    case 'low':
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function WatchItemsTab({ watchItems, onCreate, onUpdate, onDelete }: WatchItemsTabProps) {
  const [filter, setFilter] = useState<StatusFilter>('active');
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<WatchSeverity>('medium');
  const [status, setStatus] = useState<WatchStatus>('open');
  const [firstNotedDate, setFirstNotedDate] = useState(todayIsoLocal());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSeverity, setEditSeverity] = useState<WatchSeverity>('medium');
  const [editStatus, setEditStatus] = useState<WatchStatus>('open');
  const [editNotes, setEditNotes] = useState('');

  const activeCount = watchItems.filter((w) => w.status !== 'resolved').length;
  const resolvedCount = watchItems.filter((w) => w.status === 'resolved').length;

  const filtered = watchItems.filter((w) => {
    if (filter === 'active') return w.status !== 'resolved';
    if (filter === 'resolved') return w.status === 'resolved';
    return true;
  });

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a title for the watch item.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        title: title.trim(),
        severity,
        status,
        notes: notes.trim(),
        firstNotedDate,
      });
      setTitle('');
      setNotes('');
      setSeverity('medium');
      setStatus('open');
      setFirstNotedDate(todayIsoLocal());
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create watch item.');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item: WatchItem) {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditSeverity(item.severity);
    setEditStatus(item.status);
    setEditNotes(item.notes);
  }

  async function handleEditSave(e: FormEvent) {
    e.preventDefault();
    if (!editingId || !editTitle.trim()) return;
    setSaving(true);
    try {
      await onUpdate(editingId, {
        title: editTitle.trim(),
        severity: editSeverity,
        status: editStatus,
        notes: editNotes.trim(),
      });
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(item: WatchItem, nextStatus: WatchStatus) {
    await onUpdate(item.id, { status: nextStatus });
  }

  async function handleDelete(item: WatchItem) {
    if (!window.confirm(`Delete watch item "${item.title}"?`)) return;
    await onDelete(item.id);
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Watch Items &amp; Ongoing Issues ({activeCount} active)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Track slow leaks, intermittent dashboard lights, noises, and upcoming mechanic
              recommendations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="self-start rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-600 sm:self-auto"
          >
            {showAddForm ? 'Close Form' : '+ Add Watch Item'}
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {(
            [
              ['active', `Active (${activeCount})`],
              ['resolved', `Resolved (${resolvedCount})`],
              ['all', `All (${watchItems.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="mt-4 space-y-3 rounded-xl border border-sky-200 bg-sky-50/50 p-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">New Watch Item</h3>
            {error && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
            )}
            <div>
              <label htmlFor="watch-title" className="block text-xs font-medium text-slate-700">
                Issue Title *
              </label>
              <input
                id="watch-title"
                type="text"
                required
                placeholder="e.g., Slow coolant drip, Brake light check, Squeak on cold start"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="watch-severity"
                  className="block text-xs font-medium text-slate-700"
                >
                  Severity
                </label>
                <select
                  id="watch-severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as WatchSeverity)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label htmlFor="watch-status" className="block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  id="watch-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as WatchStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="open">Open</option>
                  <option value="monitoring">Monitoring</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label htmlFor="watch-date" className="block text-xs font-medium text-slate-700">
                  First Noted
                </label>
                <input
                  id="watch-date"
                  type="date"
                  value={firstNotedDate}
                  onChange={(e) => setFirstNotedDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
            <div>
              <label htmlFor="watch-notes" className="block text-xs font-medium text-slate-700">
                Details / Symptoms / Next Steps
              </label>
              <textarea
                id="watch-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Watch Item'}
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No watch items in this view.
          </div>
        ) : (
          filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              {editingId === item.id ? (
                <form onSubmit={handleEditSave} className="space-y-3">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={editSeverity}
                      onChange={(e) => setEditSeverity(e.target.value as WatchSeverity)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="high">High Severity</option>
                      <option value="medium">Medium Severity</option>
                      <option value="low">Low Severity</option>
                    </select>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as WatchStatus)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="open">Open</option>
                      <option value="monitoring">Monitoring</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                  </div>
                </form>
              ) : (
                <div>
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${severityPill(item.severity)}`}
                        >
                          {item.severity}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                          {item.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        First noted {item.firstNotedDate}
                        {item.resolvedDate ? ` · Resolved ${item.resolvedDate}` : ''}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {item.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(item, 'resolved')}
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          Mark Resolved
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(item, 'open')}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {item.notes && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-700">{item.notes}</p>
                  )}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
