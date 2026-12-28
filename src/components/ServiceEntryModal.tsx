import { useEffect, useState, type FormEvent } from 'react';
import type { MaintenanceRule, ServiceEntry } from '../model/index.ts';
import type { CreateServiceInput } from '../lib/api.ts';
import { todayIsoLocal } from '../lib/format.ts';
import { IconWrench, IconX } from './Icons.tsx';

export interface ServiceEntryModalProps {
  open: boolean;
  rules: readonly MaintenanceRule[];
  currentOdometer: number;
  initialCategoryKey?: string | null;
  initialTask?: string;
  editingEntry?: ServiceEntry | null;
  onClose: () => void;
  onSave: (input: CreateServiceInput, editingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ServiceEntryModal({
  open,
  rules,
  currentOdometer,
  initialCategoryKey = null,
  initialTask = '',
  editingEntry = null,
  onClose,
  onSave,
  onDelete,
}: ServiceEntryModalProps) {
  const [categoryKey, setCategoryKey] = useState<string>('');
  const [task, setTask] = useState('');
  const [serviceDate, setServiceDate] = useState(todayIsoLocal());
  const [dateEstimated, setDateEstimated] = useState(false);
  const [mileageText, setMileageText] = useState('');
  const [mileageEstimated, setMileageEstimated] = useState(false);
  const [costText, setCostText] = useState('');
  const [shop, setShop] = useState('');
  const [comments, setComments] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (editingEntry) {
      setCategoryKey(editingEntry.categoryKey ?? '');
      setTask(editingEntry.task);
      setServiceDate(editingEntry.serviceDate);
      setDateEstimated(editingEntry.dateEstimated);
      setMileageText(editingEntry.mileage !== null ? String(editingEntry.mileage) : '');
      setMileageEstimated(editingEntry.mileageEstimated);
      setCostText(editingEntry.costCents !== null ? (editingEntry.costCents / 100).toFixed(2) : '');
      setShop(editingEntry.shop);
      setComments(editingEntry.comments);
    } else {
      const cat = initialCategoryKey ?? '';
      setCategoryKey(cat);
      const matchedRule = rules.find((r) => r.categoryKey === cat);
      setTask(initialTask || matchedRule?.label || '');
      setServiceDate(todayIsoLocal());
      setDateEstimated(false);
      setMileageText(currentOdometer > 0 ? String(currentOdometer) : '');
      setMileageEstimated(false);
      setCostText('');
      setShop('');
      setComments('');
    }
  }, [open, editingEntry, initialCategoryKey, initialTask, currentOdometer, rules]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  function handleCategoryChange(nextCat: string) {
    const prevRule = rules.find((r) => r.categoryKey === categoryKey);
    const nextRule = rules.find((r) => r.categoryKey === nextCat);
    setCategoryKey(nextCat);
    if (!task.trim() || (prevRule && task === prevRule.label)) {
      setTask(nextRule?.label ?? '');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedTask = task.trim();
    if (!trimmedTask) {
      setError('Please enter a repair or service task name.');
      return;
    }

    let mileage: number | null = null;
    if (mileageText.trim() !== '') {
      const parsedMiles = Number(mileageText.replace(/,/g, ''));
      if (!Number.isInteger(parsedMiles) || parsedMiles < 0) {
        setError('Mileage must be a whole non-negative number.');
        return;
      }
      mileage = parsedMiles;
    }

    let costCents: number | null = null;
    if (costText.trim() !== '') {
      const parsedCost = Number(costText.replace(/[$,]/g, ''));
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        setError('Cost must be a valid dollar amount.');
        return;
      }
      costCents = Math.round(parsedCost * 100);
    }

    setSaving(true);
    try {
      await onSave(
        {
          categoryKey: categoryKey || null,
          task: trimmedTask,
          serviceDate,
          dateEstimated,
          mileage,
          mileageEstimated,
          costCents,
          shop: shop.trim(),
          comments: comments.trim(),
        },
        editingEntry?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingEntry || !onDelete) return;
    if (!window.confirm(`Delete "${editingEntry.task}" from ${editingEntry.serviceDate}?`)) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(editingEntry.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl ring-1 ring-slate-200 sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-200/70">
              <IconWrench className="h-4 w-4" />
            </div>
            <h2 id="service-modal-title" className="text-base font-bold text-slate-900">
              {editingEntry ? 'Edit Service Entry' : 'Log Repair or Service'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="svc-category"
              className="block text-xs font-medium uppercase tracking-wide text-slate-600"
            >
              Maintenance Category (links to official interval)
            </label>
            <select
              id="svc-category"
              value={categoryKey}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="">General Repair / Unscheduled Note</option>
              {rules.map((r) => (
                <option key={r.categoryKey} value={r.categoryKey}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="svc-task"
              className="block text-xs font-medium uppercase tracking-wide text-slate-600"
            >
              Task / Repair Description *
            </label>
            <input
              id="svc-task"
              type="text"
              required
              placeholder="e.g., Oil Change, Replaced Spark Plugs, Flat Tire"
              value={task}
              onChange={(e) => setTask(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="svc-date"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Date *
              </label>
              <input
                id="svc-date"
                type="date"
                required
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <label className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={dateEstimated}
                  onChange={(e) => setDateEstimated(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Date is estimated
              </label>
            </div>

            <div>
              <label
                htmlFor="svc-mileage"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Odometer (miles)
              </label>
              <input
                id="svc-mileage"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder={currentOdometer > 0 ? String(currentOdometer) : 'e.g., 135448'}
                value={mileageText}
                onChange={(e) => setMileageText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <label className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={mileageEstimated}
                  onChange={(e) => setMileageEstimated(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Mileage is estimated
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="svc-cost"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Total Cost ($)
              </label>
              <input
                id="svc-cost"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                value={costText}
                onChange={(e) => setCostText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="svc-shop"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Shop / DIY
              </label>
              <input
                id="svc-shop"
                type="text"
                placeholder="DIY, AutoZone, Local Shop..."
                value={shop}
                onChange={(e) => setShop(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="svc-comments"
              className="block text-xs font-medium uppercase tracking-wide text-slate-600"
            >
              Notes / Parts / Warranty
            </label>
            <textarea
              id="svc-comments"
              rows={3}
              placeholder="Part numbers, oil weight, warranty terms, or mechanic notes..."
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            {editingEntry && onDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Delete
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingEntry ? 'Save Changes' : 'Save Entry'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
