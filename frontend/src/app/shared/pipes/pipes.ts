import { Pipe, PipeTransform } from '@angular/core';
import { enumLabel } from '../../core/utils/api-utils';

const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 2 });
const INR_WHOLE = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const INR_COMPACT = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });

export function formatInr(value: number | null | undefined, mode: 'full' | 'whole' | 'compact' = 'full'): string {
  const v = Number(value ?? 0);
  if (mode === 'compact') return INR_COMPACT.format(v);
  if (mode === 'whole') return INR_WHOLE.format(v);
  return INR.format(v);
}

/** Indian-grouped rupees: 95000 -> ₹95,000.00 */
@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  transform(value: number | null | undefined, mode: 'full' | 'whole' | 'compact' = 'full'): string {
    return formatInr(value, mode);
  }
}

/** 502100001001 -> ••••1001. Already-masked values pass through. */
@Pipe({ name: 'maskAccount' })
export class MaskAccountPipe implements PipeTransform {
  transform(value: string | null | undefined, reveal = false): string {
    if (!value) return '';
    if (reveal) return value.replace(/(\d{4})(?=\d)/g, '$1 ');
    return '•••• ' + value.slice(-4);
  }
}

/** "3 min ago", "yesterday", or a date. */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    if (!value) return '';
    const date = typeof value === 'string' ? new Date(value) : value;
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (seconds < 45) return 'just now';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days === 1) return 'yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}

/** SUSPECTED_MULE -> Suspected mule */
@Pipe({ name: 'enumLabel' })
export class EnumLabelPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return enumLabel(value);
  }
}
