import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../services/auth.service';
import { authInterceptor, errorInterceptor } from './interceptors';

describe('HTTP interceptors', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  const auth = { token: 'current-token' as string | null, logout: jasmine.createSpy('logout') };

  beforeEach(() => {
    auth.token = 'current-token';
    auth.logout.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('attaches the bearer token to API calls', () => {
    http.get('/api/accounts').subscribe();
    expect(backend.expectOne('/api/accounts').request.headers.get('Authorization')).toBe('Bearer current-token');
  });

  it('never sends the token to other hosts or to the login endpoint', () => {
    http.get('https://fonts.googleapis.com/css').subscribe();
    http.post('/api/auth/login', {}).subscribe();
    expect(backend.expectOne('https://fonts.googleapis.com/css').request.headers.has('Authorization')).toBeFalse();
    expect(backend.expectOne('/api/auth/login').request.headers.has('Authorization')).toBeFalse();
  });

  it('signs out when the current token is rejected', () => {
    http.get('/api/accounts').subscribe({ error: () => undefined });
    backend.expectOne('/api/accounts').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).toHaveBeenCalled();
  });

  it('ignores a late 401 from a request sent with an older token', () => {
    http.get('/api/security/status').subscribe({ error: () => undefined });
    const req = backend.expectOne('/api/security/status');
    auth.token = 'new-user-token'; // someone else signed in while the request was in flight
    req.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('does not sign out on a failed login attempt', () => {
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
