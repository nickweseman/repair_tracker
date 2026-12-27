export function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMiles(miles: number | null): string {
  if (miles === null) return '—';
  return `${miles.toLocaleString()} mi`;
}

export function formatCurrencyCents(cents: number | null): string {
  if (cents === null) return '—';
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatInterval(miles: number | null, months: number | null): string {
  const parts: string[] = [];
  if (miles !== null) parts.push(`${miles.toLocaleString()} mi`);
  if (months !== null) {
    if (months % 12 === 0 && months >= 12) {
      const yrs = months / 12;
      parts.push(`${yrs} ${yrs === 1 ? 'yr' : 'yrs'}`);
    } else {
      parts.push(`${months} mo`);
    }
  }
  return parts.length ? `Every ${parts.join(' / ')}` : 'As needed';
}

export function formatDurationDays(days: number): string {
  const abs = Math.abs(days);
  if (abs >= 365) {
    const yrs = Math.round((abs / 365.25) * 10) / 10;
    return `${yrs} ${yrs === 1 ? 'yr' : 'yrs'}`;
  }
  if (abs >= 45) {
    const mos = Math.round(abs / 30.4375);
    return `${mos} mo`;
  }
  return `${abs} ${abs === 1 ? 'day' : 'days'}`;
}
