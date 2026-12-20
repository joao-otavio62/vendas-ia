import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Usuario } from '../../core/modelos';
import { AdminComponent, ContaComponent } from './conta-admin.components';

const USUARIO: Usuario = {
  id: 'user-test-1',
  nome: 'Conta Exemplo',
  email: 'conta.exemplo@test.local',
  role: 'Admin',
  telefoneWhatsApp: null,
  statusAssinatura: 'Ativo',
  plano: 'profissional',
};

describe('ContaComponent', () => {
  let fixture: ComponentFixture<ContaComponent>;
  let api: jasmine.SpyObj<ApiService>;
  let atualizarUsuario: jasmine.Spy;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['atualizarWhatsApp']);
    atualizarUsuario = jasmine.createSpy('atualizarUsuario');

    await TestBed.configureTestingModule({
      imports: [ContaComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { usuario: signal(USUARIO), atualizarUsuario } },
      ],
    }).compileComponents();
  });

  afterEach(() => fixture.destroy());

  it('associa o estado de salvamento ao botão e anuncia o resultado', () => {
    const resposta = new Subject<Usuario>();
    api.atualizarWhatsApp.and.returnValue(resposta);
    fixture = TestBed.createComponent(ContaComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const campo = host.querySelector<HTMLInputElement>('#whats')!;
    campo.value = '11999998888';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const botao = host.querySelector<HTMLButtonElement>('form button[type="submit"]')!;
    expect(botao.disabled).toBeTrue();
    expect(botao.textContent).toContain('Salvando');

    resposta.next({ ...USUARIO, telefoneWhatsApp: '11999998888' });
    fixture.detectChanges();

    expect(atualizarUsuario).toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')?.textContent).toContain('WhatsApp vinculado');
    expect(botao.disabled).toBeFalse();
  });
});

describe('AdminComponent', () => {
  let fixture: ComponentFixture<AdminComponent>;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['contasTeste', 'criarContaTeste']);

    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
  });

  afterEach(() => fixture.destroy());

  it('distingue carregamento e lista vazia', () => {
    const resposta = new Subject<Usuario[]>();
    api.contasTeste.and.returnValue(resposta);
    fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[aria-labelledby="t-contas"]')?.getAttribute('aria-busy')).toBe('true');
    expect(host.textContent).toContain('Carregando contas');

    resposta.next([]);
    fixture.detectChanges();

    expect(host.querySelector('[aria-labelledby="t-contas"]')?.getAttribute('aria-busy')).toBe('false');
    expect(host.textContent).toContain('Nenhuma conta de demonstração cadastrada');
  });

  it('mostra erro da lista e permite retry sem esconder dados retornados', () => {
    api.contasTeste.and.returnValues(
      throwError(() => new Error('Falha simulada')),
      of([USUARIO]),
    );
    fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Algo deu errado');

    host.querySelector<HTMLButtonElement>('[aria-labelledby="t-contas"] button')!.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Conta Exemplo');
    expect(host.textContent).toContain('conta.exemplo@test.local');
    expect(host.textContent).not.toContain('senha');
  });

  it('mantém os campos preenchidos após erro de criação e não exibe a senha', () => {
    api.contasTeste.and.returnValue(of([]));
    api.criarContaTeste.and.returnValue(throwError(() => new Error('Falha simulada')));
    fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const preencher = (seletor: string, valor: string): void => {
      const campo = host.querySelector<HTMLInputElement>(seletor)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    };
    preencher('#a-nome', 'Vendedor de Teste');
    preencher('#a-email', 'vendedor.teste@test.local');
    preencher('#a-senha', 'SenhaTeste123');

    host.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(host.querySelector<HTMLInputElement>('#a-nome')?.value).toBe('Vendedor de Teste');
    expect(host.querySelector<HTMLInputElement>('#a-email')?.value).toBe('vendedor.teste@test.local');
    expect(host.querySelector<HTMLInputElement>('#a-senha')?.value).toBe('SenhaTeste123');
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Algo deu errado');
    expect(host.textContent).not.toContain('SenhaTeste123');
  });
});
