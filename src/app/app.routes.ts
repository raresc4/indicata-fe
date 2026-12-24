import { Routes } from '@angular/router';

import { unsavedChangesGuard } from './guards/unsaved-changes.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./components/projects-page/projects-page').then((m) => m.ProjectsPage),
  },
  {
    path: 'login',
    loadComponent: () => import('./components/login-page/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./components/register-page/register-page').then((m) => m.RegisterPage),
  },
  {
    path: 'new-project',
    loadComponent: () =>
      import('./components/project-setup-wizard-page/project-setup-wizard-page').then(
        (m) => m.ProjectSetupWizardPage,
      ),
  },
  {
    path: 'project/:projectId/documents',
    loadComponent: () =>
      import('./components/documents-page/documents-page').then((m) => m.DocumentsPage),
  },
  {
    path: 'project/:projectId/indicators',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./components/dashboard-page/dashboard-page').then((m) => m.DashboardPage),
  },
  { path: '**', redirectTo: '' },
];
