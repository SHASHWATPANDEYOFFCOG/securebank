import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { authGuard, guestGuard, roleGuard } from './guards';

describe('route guards', () => {
  const auth = {
    authenticated: false,
    role: 'CUSTOMER' as 'CUSTOMER' | 'ADMIN',
    isAuthenticated: () => auth.authenticated,
    user: () => (auth.authenticated ? { role: auth.role } : null),
    homeRoute: () => (auth.role === 'ADMIN' ? '/admin' : '/dashboard'),
  };

  const run = (guard: typeof authGuard, data: Record<string, unknown> = {}, url = '/transfers') =>
    TestBed.runInInjectionContext(() => guard({ data } as unknown as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));

  const urlOf = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  beforeEach(() => {
    auth.authenticated = false;
    auth.role = 'CUSTOMER';
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });

  describe('authGuard', () => {
    it('redirects signed-out visitors to login and remembers where they were going', () => {
      expect(urlOf(run(authGuard))).toBe('/login?returnUrl=%2Ftransfers');
    });

    it('lets signed-in users through', () => {
      auth.authenticated = true;
      expect(run(authGuard)).toBeTrue();
    });
  });

  describe('roleGuard', () => {
    it('allows a matching role', () => {
      auth.authenticated = true;
      expect(run(roleGuard, { roles: ['CUSTOMER'] })).toBeTrue();
    });

    it('sends a customer away from admin routes', () => {
      auth.authenticated = true;
      expect(urlOf(run(roleGuard, { roles: ['ADMIN'] }))).toBe('/dashboard');
    });

    it('sends an admin away from customer routes', () => {
      auth.authenticated = true;
      auth.role = 'ADMIN';
      expect(urlOf(run(roleGuard, { roles: ['CUSTOMER'] }))).toBe('/admin');
    });
  });

  describe('guestGuard', () => {
    it('keeps signed-in users off the login page', () => {
      auth.authenticated = true;
      expect(urlOf(run(guestGuard))).toBe('/dashboard');
    });

    it('shows login to visitors', () => {
      expect(run(guestGuard)).toBeTrue();
    });
  });
});
