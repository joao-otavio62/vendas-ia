import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { AppShellComponent } from './app-shell.component';

describe('AppShellComponent mobile drawer', () => {
  let fixture: ComponentFixture<AppShellComponent>;
  let desktopViewport: boolean;

  beforeEach(async () => {
    desktopViewport = false;
    spyOn(window, 'matchMedia').and.callFake(() => ({ matches: desktopViewport } as MediaQueryList));

    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            usuario: signal(null),
            ehAdmin: () => false,
            logout: jasmine.createSpy('logout'),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('expõe e mostra o drawer ao abrir, e restaura o foco ao fechá-lo com Escape', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const drawer = host.querySelector<HTMLElement>('#menu-lateral')!;
    const abrir = host.querySelector<HTMLButtonElement>('[aria-controls="menu-lateral"]')!;

    expect(drawer.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(drawer).display).toBe('none');

    abrir.click();
    fixture.detectChanges();

    expect(drawer.getAttribute('aria-hidden')).toBe('false');
    expect(getComputedStyle(drawer).display).toBe('block');
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(document.activeElement).toBe(host.querySelector('.nav-link'));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    expect(drawer.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(drawer).display).toBe('none');
    expect(document.activeElement).toBe(abrir);
  });

  it('fecha pelo scrim e volta a ocultar o drawer', () => {
    const host = fixture.nativeElement as HTMLElement;
    const abrir = host.querySelector<HTMLButtonElement>('[aria-controls="menu-lateral"]')!;
    abrir.click();
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.drawer-scrim')!.click();
    fixture.detectChanges();

    const drawer = host.querySelector<HTMLElement>('#menu-lateral')!;
    expect(drawer.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(drawer).display).toBe('none');
  });

  it('mantém o drawer exposto à tecnologia assistiva no desktop', () => {
    desktopViewport = true;
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();

    const drawer = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#menu-lateral')!;
    expect(drawer.getAttribute('aria-hidden')).toBe('false');
    expect(getComputedStyle(drawer).display).not.toBe('none');
  });
});
