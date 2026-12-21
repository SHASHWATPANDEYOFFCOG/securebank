import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/guards';

const customer = { roles: ['CUSTOMER'] };
const admin = { roles: ['ADMIN'] };

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: '',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/auth-layout.component').then(m => m.AuthLayoutComponent),
    children: [
      { path: 'login', title: 'Sign in · SecureBank', loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
      { path: 'register', title: 'Open an account · SecureBank', loadComponent: () => import('./features/auth/register.component').then(m => m.RegisterComponent) },
    ],
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shared/components/app-shell.component').then(m => m.AppShellComponent),
    children: [
      // ---------------------------------------------------------------- customer
      { path: 'dashboard', title: 'Overview · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'accounts', title: 'My accounts · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/accounts/accounts.component').then(m => m.AccountsComponent) },
      { path: 'accounts/:id', title: 'Account · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/accounts/account-detail.component').then(m => m.AccountDetailComponent) },
      { path: 'transfers', title: 'Send money · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/transfers/transfer.component').then(m => m.TransferComponent) },
      { path: 'transfers/:ref', title: 'Payment status · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/transfers/transfer-status.component').then(m => m.TransferStatusComponent) },
      { path: 'payees', title: 'Payees · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/payees/payees.component').then(m => m.PayeesComponent) },
      { path: 'transactions', title: 'Transaction history · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/transactions/transactions.component').then(m => m.TransactionsComponent) },
      { path: 'scam-shield', title: 'Scam Shield · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/scam-shield/scam-shield.component').then(m => m.ScamShieldComponent) },
      { path: 'report-scam', title: 'Report a scam · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/scam-shield/report-scam.component').then(m => m.ReportScamComponent) },
      { path: 'security', title: 'Security center · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/security/security-center.component').then(m => m.SecurityCenterComponent) },
      { path: 'security/frozen', title: 'Accounts frozen · SecureBank', canActivate: [roleGuard], data: customer,
        loadComponent: () => import('./features/security/frozen.component').then(m => m.FrozenComponent) },
      { path: 'settings', title: 'Settings · SecureBank',
        loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent) },

      // ---------------------------------------------------------------- admin
      {
        path: 'admin',
        canActivate: [roleGuard],
        data: admin,
        children: [
          { path: '', title: 'Admin overview · SecureBank', loadComponent: () => import('./features/admin/admin-ops-pages').then(m => m.AdminOverviewComponent) },
          { path: 'users', title: 'Users · SecureBank', loadComponent: () => import('./features/admin/admin-ops-pages').then(m => m.AdminUsersComponent) },
          { path: 'accounts', title: 'Accounts · SecureBank', loadComponent: () => import('./features/admin/admin-ops-pages').then(m => m.AdminAccountsComponent) },
          { path: 'transactions', title: 'Transactions · SecureBank', loadComponent: () => import('./features/admin/admin-ops-pages').then(m => m.AdminTransactionsComponent) },
          { path: 'fraud', title: 'Fraud monitoring · SecureBank', loadComponent: () => import('./features/admin/fraud-dashboard.component').then(m => m.FraudDashboardComponent) },
          { path: 'held-transfers', title: 'Held transfers · SecureBank', loadComponent: () => import('./features/admin/admin-fraud-pages').then(m => m.HeldTransfersComponent) },
          { path: 'reports', title: 'Scam reports · SecureBank', loadComponent: () => import('./features/admin/admin-fraud-pages').then(m => m.ScamReportsComponent) },
          { path: 'mule-detection', title: 'Mule detection · SecureBank', loadComponent: () => import('./features/admin/admin-fraud-pages').then(m => m.MuleDetectionComponent) },
          { path: 'audit-logs', title: 'Audit logs · SecureBank', loadComponent: () => import('./features/admin/admin-ops-pages').then(m => m.AuditLogsComponent) },
        ],
      },
    ],
  },
  { path: '**', title: 'Page not found · SecureBank', loadComponent: () => import('./features/not-found.component').then(m => m.NotFoundComponent) },
];
