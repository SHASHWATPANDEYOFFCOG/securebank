import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { ApiError } from '../models/api.models';

/** The customer-facing message from any API error, never a raw stack or status text. */
export function apiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'We can’t reach SecureBank right now. Check your connection and try again.';
    }
    const body = error.error as Partial<ApiError> | null;
    if (body && typeof body === 'object' && typeof body.message === 'string' && body.message.length > 0) {
      return body.message;
    }
  }
  return fallback;
}

/** Field-level validation messages from a 400 response, keyed by request field. */
export function apiFieldErrors(error: unknown): Record<string, string> {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    return (error.error as Partial<ApiError>).fieldErrors ?? {};
  }
  return {};
}

/** Builds HttpParams, skipping empty values so the backend receives only real filters. */
export function toParams(values: Record<string, string | number | boolean | null | undefined>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}

/** yyyy-MM-dd in the viewer's local time zone. */
export function isoDate(date: Date | null | undefined): string | undefined {
  if (!date) return undefined;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Triggers a browser download for a blob returned by the API. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function enumLabel(value: string | null | undefined): string {
  if (!value) return '';
  return value.toLowerCase().split('_').map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');
}

export const SCAM_CATEGORY_LABELS: Record<string, string> = {
  FAKE_JOB: 'Fake job offer',
  INVESTMENT: 'Investment scam',
  DIGITAL_ARREST: 'Digital arrest',
  KYC_UPDATE: 'KYC update',
  OTHER: 'Other',
};
