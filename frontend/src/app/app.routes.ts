import { Routes } from '@angular/router';
import {
  adminGuard,
  autenticadoChildGuard,
  autenticadoGuard,
  visitanteGuard,
} from './core/interceptores';

// Páginas carregadas sob demanda (lazy) para a landing abrir rápido.
export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/landing/landing.component').then(
        (m) => m.LandingComponent,
      ),
    title: 'VendasIA — cadastro de vendas com IA',
  },
  {
    path: 'login',
    canActivate: [visitanteGuard],
    loadComponent: () =>
      import('./pages/auth/auth.components').then((m) => m.LoginComponent),
    title: 'Entrar · VendasIA',
  },
  {
    path: 'cadastro',
    canActivate: [visitanteGuard],
    loadComponent: () =>
      import('./pages/auth/auth.components').then((m) => m.CadastroComponent),
    title: 'Criar conta · VendasIA',
  },
  ...(['sucesso', 'cancelada', 'simulada'] as const).map((tipo) => ({
    path: `assinatura/${tipo}`,
    data: { tipo },
    loadComponent: () =>
      import('./pages/auth/auth.components').then((m) => m.AssinaturaComponent),
    title: 'Assinatura · VendasIA',
  })),
  {
    path: 'app',
    canActivate: [autenticadoGuard],
    canActivateChild: [autenticadoChildGuard],
    loadComponent: () =>
      import('./pages/app-shell/app-shell.component').then(
        (m) => m.AppShellComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'ia' },
      {
        path: 'ia',
        loadComponent: () =>
          import('./pages/ia/ia-chat.component').then((m) => m.IaChatComponent),
        title: 'Cadastro com IA · VendasIA',
      },
      {
        path: 'clientes',
        loadComponent: () =>
          import('./pages/clientes/clientes.component').then(
            (m) => m.ClientesComponent,
          ),
        title: 'Clientes · VendasIA',
      },
      {
        path: 'vendas/nova',
        loadComponent: () =>
          import('./pages/vendas/venda-manual.component').then(
            (m) => m.VendaManualComponent,
          ),
        title: 'Venda manual · VendasIA',
      },
      {
        path: 'catalogo',
        loadComponent: () =>
          import('./pages/catalogo/catalogo.component').then(
            (m) => m.CatalogoComponent,
          ),
        title: 'Catálogo · VendasIA',
      },
      {
        path: 'conta',
        loadComponent: () =>
          import('./pages/conta/conta-admin.components').then(
            (m) => m.ContaComponent,
          ),
        title: 'Minha conta · VendasIA',
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/conta/conta-admin.components').then(
            (m) => m.AdminComponent,
          ),
        title: 'Cadastro teste · VendasIA',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
