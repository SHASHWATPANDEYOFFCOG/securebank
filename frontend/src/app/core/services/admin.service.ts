import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AccountFlag, AccountStatus, AdminAccount, AdminOverview, AdminTransaction, AdminUser, AuditLog, FlagStatus, FlagType,
  FraudStats, HeldTransfer, HoldStatus, MuleDetectionResult, Page, ScamReport, TransactionStatus, TransactionType,
} from '../models/api.models';
import { toParams } from '../utils/api-utils';

const ADMIN = `${environment.apiUrl}/admin`;

export interface PageQuery { page: number; size: number; sort?: string; }

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  overview(): Observable<AdminOverview> { return this.http.get<AdminOverview>(`${ADMIN}/overview`); }

  users(q: PageQuery & { search?: string }): Observable<Page<AdminUser>> {
    return this.http.get<Page<AdminUser>>(`${ADMIN}/users`, { params: toParams({ ...q }) });
  }

  accounts(q: PageQuery & { search?: string; status?: AccountStatus | '' }): Observable<Page<AdminAccount>> {
    return this.http.get<Page<AdminAccount>>(`${ADMIN}/accounts`, { params: toParams({ ...q }) });
  }

  freeze(id: number): Observable<AdminAccount> { return this.http.patch<AdminAccount>(`${ADMIN}/accounts/${id}/freeze`, {}); }
  unfreeze(id: number): Observable<AdminAccount> { return this.http.patch<AdminAccount>(`${ADMIN}/accounts/${id}/unfreeze`, {}); }

  transactions(q: PageQuery & { search?: string; type?: TransactionType | ''; status?: TransactionStatus | '' }): Observable<Page<AdminTransaction>> {
    return this.http.get<Page<AdminTransaction>>(`${ADMIN}/transactions`, { params: toParams({ ...q }) });
  }

  auditLogs(q: PageQuery & { userEmail?: string; action?: string; from?: string; to?: string }): Observable<Page<AuditLog>> {
    return this.http.get<Page<AuditLog>>(`${ADMIN}/audit-logs`, { params: toParams({ ...q }) });
  }
}

@Injectable({ providedIn: 'root' })
export class FraudMonitoringService {
  private readonly http = inject(HttpClient);

  stats(): Observable<FraudStats> { return this.http.get<FraudStats>(`${ADMIN}/fraud/stats`); }

  flags(q: PageQuery & { status?: FlagStatus | ''; type?: FlagType | '' }): Observable<Page<AccountFlag>> {
    return this.http.get<Page<AccountFlag>>(`${ADMIN}/fraud/flags`, { params: toParams({ ...q }) });
  }

  review(id: number, action: 'CONFIRM' | 'DISMISS', note?: string): Observable<AccountFlag> {
    return this.http.patch<AccountFlag>(`${ADMIN}/fraud/flags/${id}`, { action, note });
  }

  heldTransfers(q: PageQuery & { status?: HoldStatus | '' }): Observable<Page<HeldTransfer>> {
    return this.http.get<Page<HeldTransfer>>(`${ADMIN}/fraud/held-transfers`, { params: toParams({ ...q }) });
  }

  reject(id: number, note?: string): Observable<HeldTransfer> {
    return this.http.patch<HeldTransfer>(`${ADMIN}/fraud/held-transfers/${id}/reject`, { note });
  }

  reports(q: PageQuery & { search?: string }): Observable<Page<ScamReport>> {
    return this.http.get<Page<ScamReport>>(`${ADMIN}/fraud/reports`, { params: toParams({ ...q }) });
  }

  runMuleDetection(): Observable<MuleDetectionResult> {
    return this.http.post<MuleDetectionResult>(`${ADMIN}/fraud/mule-detection/run`, {});
  }
}
