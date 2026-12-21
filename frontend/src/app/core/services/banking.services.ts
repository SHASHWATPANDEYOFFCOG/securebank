import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Account, AccountSummary, HeldTransfer, MessageResponse, OpenAccountRequest, Page, PanicFreezeResponse, Payee, PayeeLookup,
  RiskPolicy, ScamReport, ScamReportRequest, ScamReportResult, ScamShieldSummary, SecurityEvent, SecurityStatus, Transaction,
  TransactionQuery, TransferLimits, TransferRequest, TransferResponse, UnfreezeResponse,
} from '../models/api.models';
import { toParams } from '../utils/api-utils';

const API = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);

  list(): Observable<Account[]> { return this.http.get<Account[]>(`${API}/accounts`); }
  get(id: number): Observable<Account> { return this.http.get<Account>(`${API}/accounts/${id}`); }
  summary(): Observable<AccountSummary> { return this.http.get<AccountSummary>(`${API}/accounts/summary`); }
  open(request: OpenAccountRequest): Observable<Account> { return this.http.post<Account>(`${API}/accounts`, request); }
}

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly http = inject(HttpClient);

  history(accountId: number, q: TransactionQuery): Observable<Page<Transaction>> {
    return this.http.get<Page<Transaction>>(`${API}/accounts/${accountId}/transactions`, {
      params: toParams({ ...q }),
    });
  }

  statement(accountId: number, from: string, to: string): Observable<Blob> {
    return this.http.get(`${API}/accounts/${accountId}/statement`, { params: toParams({ from, to }), responseType: 'blob' });
  }
}

/**
 * Transfers always return a Scam Shield verdict. A BLOCKED transfer arrives as HTTP 403 with the same body,
 * so it is turned back into a normal value here: the UI shows the blocked screen instead of an error.
 */
@Injectable({ providedIn: 'root' })
export class TransferService {
  private readonly http = inject(HttpClient);

  send(request: TransferRequest): Observable<TransferResponse> {
    return this.http.post<TransferResponse>(`${API}/transfers`, request).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 403 && err.error?.outcome === 'BLOCKED') {
          return of(err.error as TransferResponse);
        }
        return throwError(() => err);
      }),
    );
  }

  get(referenceId: string): Observable<TransferResponse> { return this.http.get<TransferResponse>(`${API}/transfers/${referenceId}`); }
  confirm(referenceId: string): Observable<TransferResponse> {
    return this.http.post<TransferResponse>(`${API}/transfers/${referenceId}/confirm`, { acknowledged: true });
  }
  cancel(referenceId: string): Observable<TransferResponse> {
    return this.http.post<TransferResponse>(`${API}/transfers/${referenceId}/cancel`, {});
  }
  activeHolds(): Observable<HeldTransfer[]> { return this.http.get<HeldTransfer[]>(`${API}/transfers/held`); }
  limits(): Observable<TransferLimits> { return this.http.get<TransferLimits>(`${API}/transfers/limits`); }
}

@Injectable({ providedIn: 'root' })
export class PayeeService {
  private readonly http = inject(HttpClient);

  list(): Observable<Payee[]> { return this.http.get<Payee[]>(`${API}/payees`); }
  lookup(accountNumber: string): Observable<PayeeLookup> {
    return this.http.get<PayeeLookup>(`${API}/payees/lookup`, { params: toParams({ accountNumber }) });
  }
  add(accountNumber: string, nickname: string): Observable<Payee> {
    return this.http.post<Payee>(`${API}/payees`, { accountNumber, nickname });
  }
  remove(id: number): Observable<void> { return this.http.delete<void>(`${API}/payees/${id}`); }
}

@Injectable({ providedIn: 'root' })
export class ScamShieldService {
  private readonly http = inject(HttpClient);

  summary(): Observable<ScamShieldSummary> { return this.http.get<ScamShieldSummary>(`${API}/scam-shield/summary`); }
  policy(): Observable<RiskPolicy> { return this.http.get<RiskPolicy>(`${API}/scam-shield/policy`); }
}

@Injectable({ providedIn: 'root' })
export class ScamReportService {
  private readonly http = inject(HttpClient);

  report(request: ScamReportRequest): Observable<ScamReportResult> {
    return this.http.post<ScamReportResult>(`${API}/scam-reports`, request);
  }
  mine(): Observable<ScamReport[]> { return this.http.get<ScamReport[]>(`${API}/scam-reports/mine`); }
}

@Injectable({ providedIn: 'root' })
export class SecurityService {
  private readonly http = inject(HttpClient);

  status(): Observable<SecurityStatus> { return this.http.get<SecurityStatus>(`${API}/security/status`); }
  panicFreeze(): Observable<PanicFreezeResponse> { return this.http.post<PanicFreezeResponse>(`${API}/security/panic-freeze`, {}); }
  unfreeze(password: string): Observable<UnfreezeResponse> {
    return this.http.post<UnfreezeResponse>(`${API}/security/unfreeze`, { password, confirm: true });
  }
  changePassword(currentPassword: string, newPassword: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${API}/security/change-password`, { currentPassword, newPassword });
  }
}

@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly http = inject(HttpClient);

  /** The signed-in customer's own security events (sign-ins, transfers, freezes). */
  myEvents(page = 0, size = 10): Observable<Page<SecurityEvent>> {
    return this.http.get<Page<SecurityEvent>>(`${API}/security/events`, { params: toParams({ page, size }) });
  }
}
