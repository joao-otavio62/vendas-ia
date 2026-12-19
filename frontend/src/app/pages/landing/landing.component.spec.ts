import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LandingComponent } from './landing.component';

describe('LandingComponent local sale demo', () => {
  let fixture: ComponentFixture<LandingComponent>;

  beforeEach(async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['planos']);
    api.planos.and.returnValue(of([{
      codigo: 'plano-teste',
      nome: 'Plano de teste',
      precoMensal: 49.9,
      descricao: 'Descrição carregada da API.',
      recursos: ['Recurso real da API'],
      destaque: true,
    }]));

    await TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: ApiService, useValue: api },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LandingComponent);
    fixture.detectChanges();
  });

  it('renders the API plan fields, highlight, and registration query parameter', () => {
    const host = fixture.nativeElement as HTMLElement;
    const card = host.querySelector<HTMLElement>('.planos__card');
    const cta = card?.querySelector<HTMLAnchorElement>('.planos__cta');

    expect(card?.classList.contains('planos__card--destaque')).toBeTrue();
    expect(card?.querySelector('.planos__selo')?.textContent?.trim()).toBe('Destaque');
    expect(card?.querySelector('.planos__nome')?.textContent?.trim()).toBe('Plano de teste');
    expect(card?.querySelector('.planos__desc')?.textContent).toContain('Descrição carregada da API.');
    expect(card?.querySelector('.planos__valor')?.textContent).toContain('49,90');
    expect(card?.querySelector('.planos__lista')?.textContent).toContain('Recurso real da API');
    expect(cta?.getAttribute('href')).toBe('/cadastro?plano=plano-teste');
  });

  afterEach(() => {
    if (!fixture.componentRef.hostView.destroyed) fixture.destroy();
  });

  it('presents the localized hero and directs its primary action to the demo', () => {
    const host = fixture.nativeElement as HTMLElement;
    const title = host.querySelector<HTMLElement>('#titulo-principal');
    const cta = host.querySelector<HTMLAnchorElement>('.hero__acoes a[href="#simulador"]');

    expect(title?.getAttribute('aria-label')).toBe('Uma venda começa com sua voz.');
    expect(host.querySelector('.hero__frase')?.textContent).toContain('com sua voz.');
    expect(cta?.textContent).toContain('Testar demonstração');
    expect(host.querySelector('#simulador[aria-labelledby="titulo-demo"]')).not.toBeNull();
  });

  it('cancels pending textarea focus when the landing is destroyed', fakeAsync(() => {
    const host = fixture.nativeElement as HTMLElement;
    const textarea = host.querySelector<HTMLTextAreaElement>('#texto-simulador')!;
    textarea.value = 'Vendi 2 peças para Cliente Exemplo';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Gerar prévia'))
      ?.click();
    fixture.detectChanges();

    Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Editar texto'))
      ?.click();
    fixture.detectChanges();

    const campoEditavel = host.querySelector<HTMLTextAreaElement>('#texto-simulador')!;
    const foco = spyOn(campoEditavel, 'focus');
    fixture.destroy();
    tick(0);

    expect(foco).not.toHaveBeenCalled();
  }));

  it('loads a chosen example into the editable field without interpreting it', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const exemplo = host.querySelector<HTMLButtonElement>('.demo-card__example')!;

    exemplo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector<HTMLButtonElement>('.demo-card__actions button')?.disabled).toBeFalse();
    expect(host.querySelector<HTMLTextAreaElement>('#texto-simulador')?.value).toContain('Vendi 2 peças');
    expect(host.querySelector('.demo-card__status')?.textContent).toContain('A prévia aparece aqui');
  });

  it('shows extracted fields after a local preview is generated', () => {
    const host = fixture.nativeElement as HTMLElement;
    const status = host.querySelector<HTMLElement>('.demo-card__status[role="status"]')!;
    expect(status.textContent).toContain('A prévia aparece aqui');

    const textarea = host.querySelector<HTMLTextAreaElement>('#texto-simulador')!;
    textarea.value = 'Vendi 2 peças para Cliente Exemplo';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(textarea.value).toContain('Cliente Exemplo');

    const run = Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Gerar prévia'));
    expect(run).toBeDefined();
    let eventoDeEnvio: Event | undefined;
    host.querySelector<HTMLFormElement>('.demo-card')?.addEventListener('submit', (evento) => {
      eventoDeEnvio = evento;
    });
    run?.click();
    fixture.detectChanges();

    expect(eventoDeEnvio?.defaultPrevented).toBeTrue();
    expect(host.querySelectorAll('.demo-card__data:not(.demo-card__data--empty)').length).toBeGreaterThan(0);
    expect(host.querySelectorAll('.demo-card__highlight').length).toBeGreaterThan(0);
    expect(status.textContent).toContain('Prévia gerada');
  });
});
