import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from './auth.service';
import { autenticadoChildGuard, autenticadoGuard } from './interceptores';

@Component({ selector: 'app-pagina-privada-teste', standalone: true, template: '<p>Conteúdo privado</p>' })
class PaginaPrivadaTesteComponent {}

@Component({ selector: 'app-login-teste', standalone: true, template: '<p>Entrar</p>' })
class LoginTesteComponent {}

const rotasDeTeste: Routes = [
  {
    path: 'app',
    canActivate: [autenticadoGuard],
    canActivateChild: [autenticadoChildGuard],
    children: [
      { path: 'privado', component: PaginaPrivadaTesteComponent },
      { path: 'outro', component: PaginaPrivadaTesteComponent },
    ],
  },
  { path: 'login', component: LoginTesteComponent },
];

describe('guardas de rotas privadas', () => {
  let autenticado: boolean;

  beforeEach(() => {
    autenticado = false;
    TestBed.configureTestingModule({
      providers: [
        provideRouter(rotasDeTeste),
        {
          provide: AuthService,
          useValue: { autenticado: () => autenticado },
        },
      ],
    });
  });

  it('redireciona ao login uma tentativa não autenticada para /app', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/app/privado');

    expect(TestBed.inject(Router).url).toBe('/login?voltar=%2Fapp%2Fprivado');
    expect(harness.routeNativeElement?.textContent).toContain('Entrar');
  });

  it('permite acesso autenticado e volta a bloquear navegação entre rotas privadas', async () => {
    autenticado = true;
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/app/privado');
    expect(TestBed.inject(Router).url).toBe('/app/privado');
    expect(harness.routeNativeElement?.textContent).toContain('Conteúdo privado');

    autenticado = false;
    await harness.navigateByUrl('/app/outro');

    expect(TestBed.inject(Router).url).toBe('/login?voltar=%2Fapp%2Foutro');
  });
});
