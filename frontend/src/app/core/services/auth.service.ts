import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest, User } from '../models/api.models';

interface Session { token: string; expiresAt: string; user: User; }

const STORAGE_KEY = 'sb.session';

/**
 * Holds the signed-in session. The JWT lives in sessionStorage (cleared when the tab closes) so a refresh
 * keeps you signed in; passwords are never stored anywhere in the browser.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = signal<Session | null>(this.restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => {
    const s = this.session();
    return !!s && new Date(s.expiresAt).getTime() > Date.now();
  });
  readonly isAdmin = computed(() => this.user()?.role === 'ADMIN');
  readonly firstName = computed(() => this.user()?.fullName.split(' ')[0] ?? '');

  get token(): string | null {
    return this.isAuthenticated() ? this.session()!.token : null;
  }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, request).pipe(tap(r => this.store(r)));
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, request).pipe(tap(r => this.store(r)));
  }

  /** Clears the session. With {@code expired}, the login page explains why. */
  logout(options: { expired?: boolean; returnUrl?: string } = {}): void {
    this.session.set(null);
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
    const queryParams: Record<string, string> = {};
    if (options.expired) queryParams['expired'] = '1';
    if (options.returnUrl && options.returnUrl !== '/') queryParams['returnUrl'] = options.returnUrl;
    void this.router.navigate(['/login'], { queryParams });
  }

  homeRoute(): string {
    return this.isAdmin() ? '/admin' : '/dashboard';
  }

  private store(response: AuthResponse): void {
    const session: Session = { token: response.token, expiresAt: response.expiresAt, user: response.user };
    this.session.set(session);
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session)); } catch { /* storage unavailable */ }
  }

  private restore(): Session | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as Session;
      return new Date(session.expiresAt).getTime() > Date.now() ? session : null;
    } catch {
      return null;
    }
  }
}
