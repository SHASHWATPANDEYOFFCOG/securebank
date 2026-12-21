import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthResponse } from '../models/api.models';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let router: Router;

  const response = (role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER', expiresInMs = 3_600_000): AuthResponse => ({
    token: 'jwt-token',
    tokenType: 'Bearer',
    expiresAt: new Date(Date.now() + expiresInMs).toISOString(),
    user: { id: 1, fullName: 'Priya Sharma', email: 'priya@securebank.dev', role, createdAt: new Date().toISOString(), active: true },
  });

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => { http.verify(); sessionStorage.clear(); });

  it('starts signed out', () => {
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.token).toBeNull();
  });

  it('stores the session after login and exposes the user', () => {
    service.login({ email: 'priya@securebank.dev', password: 'Customer@123' }).subscribe();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush(response());

    expect(service.isAuthenticated()).toBeTrue();
    expect(service.token).toBe('jwt-token');
    expect(service.firstName()).toBe('Priya');
    expect(service.homeRoute()).toBe('/dashboard');
  });

  it('never stores the password', () => {
    service.login({ email: 'priya@securebank.dev', password: 'Customer@123' }).subscribe();
    http.expectOne('/api/auth/login').flush(response());
    expect(sessionStorage.getItem('sb.session')).not.toContain('Customer@123');
  });

  it('routes admins to the admin area', () => {
    service.login({ email: 'admin@securebank.dev', password: 'Admin@123' }).subscribe();
    http.expectOne('/api/auth/login').flush(response('ADMIN'));
    expect(service.isAdmin()).toBeTrue();
    expect(service.homeRoute()).toBe('/admin');
  });

  it('treats an expired token as signed out', () => {
    service.login({ email: 'priya@securebank.dev', password: 'x' }).subscribe();
    http.expectOne('/api/auth/login').flush(response('CUSTOMER', -1000));
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.token).toBeNull();
  });

  it('logout clears the session and returns to login with the reason', () => {
    service.register({ fullName: 'Priya Sharma', email: 'priya@securebank.dev', password: 'Str0ng!Pass' }).subscribe();
    http.expectOne('/api/auth/register').flush(response());
    service.logout({ expired: true, returnUrl: '/transfers' });

    expect(service.isAuthenticated()).toBeFalse();
    expect(sessionStorage.getItem('sb.session')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: '1', returnUrl: '/transfers' } });
  });
});
