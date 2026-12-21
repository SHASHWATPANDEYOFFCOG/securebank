import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { LoadingService, NotificationService } from '../services/ui.services';

const isApi = (url: string) => url.startsWith(environment.apiUrl);
const isAuthEndpoint = (url: string) => url.includes('/auth/login') || url.includes('/auth/register');

/** Attaches the JWT to API calls only, so the token never leaks to third-party hosts. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).token;
  if (!token || !isApi(req.url) || isAuthEndpoint(req.url)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};

/**
 * Cross-cutting error handling: an expired session sends you to sign-in, and network/server
 * failures get one clear message. Business errors (4xx) are left to the screen that made the call,
 * which shows them inline next to the action.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const notify = inject(NotificationService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && isApi(req.url)) {
        if (error.status === 401 && !isAuthEndpoint(req.url)) {
          // Only end the session if this request was made with the *current* token. A late 401 from a
          // request sent before sign-out (or by a previous user) must not sign out whoever is here now.
          const sentToken = req.headers.get('Authorization')?.replace('Bearer ', '');
          if (sentToken && sentToken === auth.token) {
            auth.logout({ expired: true, returnUrl: router.url });
          }
        } else if (error.status === 0) {
          notify.error('We can’t reach SecureBank right now. Check your connection and try again.');
        } else if (error.status >= 500) {
          notify.error('Something went wrong on our side. No money was moved. Please try again.');
        }
      }
      return throwError(() => error);
    }),
  );
};

/** Drives the slim progress bar at the top of the app. */
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  const loading = inject(LoadingService);
  loading.start();
  return next(req).pipe(finalize(() => loading.stop()));
};
