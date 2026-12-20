import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Sessao } from './modelos';

const TEMPO_LIMITE_MS = 15 * 60 * 1000;

const sessaoDeTeste: Sessao = {
  accessToken: 'token-de-teste',
  expiraEm: '2026-12-20T12:00:00Z',
  usuario: {
    id: 'usuario-teste',
    nome: 'Usuário de teste',
    email: 'teste@example.test',
    role: 'Vendedor',
    telefoneWhatsApp: null,
    statusAssinatura: 'Ativo',
    plano: null,
  },
};

describe('AuthService inatividade da sessão', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    sessionStorage.removeItem('vendasia_sessao_da_aba');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
  });

  afterEach(() => {
    auth.limpar();
    http.verify();
  });

  function iniciarSessao(): void {
    auth.login('teste@example.test', 'senha').subscribe();
    http.expectOne('/api/v1/auth/login').flush(sessaoDeTeste);
    expect(auth.autenticado()).toBeTrue();
  }

  function esperarLogout(): void {
    const requisicao = http.expectOne('/api/v1/auth/logout');
    expect(requisicao.request.withCredentials).toBeTrue();
    requisicao.flush({});
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  }

  it('encerra a sessão exatamente aos 15 minutos sem atividade', fakeAsync(() => {
    iniciarSessao();

    tick(TEMPO_LIMITE_MS - 1);
    expect(auth.autenticado()).toBeTrue();

    tick(1);
    expect(auth.autenticado()).toBeFalse();
    esperarLogout();
  }));

  it('reinicia o prazo com atividade real do usuário', fakeAsync(() => {
    iniciarSessao();
    tick(10 * 60 * 1000);
    document.dispatchEvent(new Event('pointerdown'));

    tick(TEMPO_LIMITE_MS - 1);
    expect(auth.autenticado()).toBeTrue();

    tick(1);
    expect(auth.autenticado()).toBeFalse();
    esperarLogout();
  }));

  it('não considera renovação de token como atividade', fakeAsync(() => {
    iniciarSessao();
    tick(14 * 60 * 1000);

    auth.renovar().subscribe();
    http.expectOne('/api/v1/auth/refresh').flush({
      ...sessaoDeTeste,
      accessToken: 'token-renovado',
    });

    tick(60 * 1000);
    expect(auth.autenticado()).toBeFalse();
    esperarLogout();
  }));

  it('nao restaura o cookie ao iniciar uma nova aba sem marcador de sessao', async () => {
    await auth.restaurar();

    expect(auth.autenticado()).toBeFalse();
    http.expectNone('/api/v1/auth/refresh');
  });

  it('restaura a sessão da mesma aba após recarregar', async () => {
    sessionStorage.setItem('vendasia_sessao_da_aba', String(Date.now()));
    const restauracao = auth.restaurar();

    http.expectOne('/api/v1/auth/refresh').flush(sessaoDeTeste);
    await restauracao;

    expect(auth.autenticado()).toBeTrue();
  });

  it('não restaura uma sessão da aba que já ficou inativa por 15 minutos', async () => {
    sessionStorage.setItem('vendasia_sessao_da_aba', String(Date.now() - TEMPO_LIMITE_MS));

    await auth.restaurar();

    expect(auth.autenticado()).toBeFalse();
    http.expectNone('/api/v1/auth/refresh');
  });

  it('não reinicia o prazo de inatividade ao restaurar uma sessão perto do limite', fakeAsync(() => {
    sessionStorage.setItem('vendasia_sessao_da_aba', String(Date.now() - 14 * 60 * 1000));
    auth.restaurar();
    http.expectOne('/api/v1/auth/refresh').flush(sessaoDeTeste);
    flushMicrotasks();

    tick(60 * 1000 - 1);
    expect(auth.autenticado()).toBeTrue();

    tick(1);
    expect(auth.autenticado()).toBeFalse();
    esperarLogout();
  }));

  it('não renova nem restaura a sessão depois de ela ser limpa', () => {
    iniciarSessao();
    auth.limpar();

    auth.renovar().subscribe();

    expect(auth.autenticado()).toBeFalse();
    http.expectNone('/api/v1/auth/refresh');
  });

  it('ignora eventos da aba oculta e verifica o tempo decorrido ao retornar', () => {
    iniciarSessao();
    const inicio = Date.now();
    const relogio = spyOn(Date, 'now').and.returnValue(inicio);
    const visibilidade = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');

    document.dispatchEvent(new Event('keydown'));
    relogio.and.returnValue(inicio + TEMPO_LIMITE_MS);
    visibilidade.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));

    expect(auth.autenticado()).toBeFalse();
    esperarLogout();
  });
});
