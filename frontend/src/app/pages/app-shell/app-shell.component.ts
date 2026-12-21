import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { SeletorTemaComponent } from '../../shared/seletor-tema.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SeletorTemaComponent],
  template: `
    <a href="#principal" class="skip-link">Pular para o conteúdo</a>
    <svg class="sr-only" aria-hidden="true" focusable="false">
      <symbol id="nav-message" viewBox="0 0 24 24">
        <path
          d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-9.5A7.5 7.5 0 0 1 10.5 4h2A7.5 7.5 0 0 1 20 11.5Z"
        />
        <path d="M8 11h8M8 14h5" />
      </symbol>
      <symbol id="nav-users" viewBox="0 0 24 24">
        <circle cx="9" cy="8" r="3" />
        <path
          d="M3 20v-1a6 6 0 0 1 12 0v1H3ZM16 5.5a3 3 0 0 1 0 5.8M18 14a4 4 0 0 1 3 4v2h-3"
        />
      </symbol>
      <symbol id="nav-receipt" viewBox="0 0 24 24">
        <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
        <path d="M8 8h8M8 12h8M8 16h4" />
      </symbol>
      <symbol id="nav-box" viewBox="0 0 24 24">
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="M3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5" />
      </symbol>
      <symbol id="nav-settings" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="3" />
        <path
          d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.8Z"
        />
      </symbol>
      <symbol id="nav-admin" viewBox="0 0 24 24">
        <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" />
        <path d="m9 12 2 2 4-4" />
      </symbol>
    </svg>

    <div class="app-layout">
      <header class="mobile-header">
        <a
          routerLink="/app"
          class="font-display text-lg font-bold text-texto no-underline"
          >VendasIA</a
        >
        <button
          #menuButton
          type="button"
          class="btn-secundario min-h-11 px-3"
          (click)="alternarMenu()"
          [attr.aria-expanded]="menuAberto()"
          aria-controls="menu-lateral"
          [attr.aria-label]="menuAberto() ? 'Fechar menu' : 'Abrir menu'"
        >
          <svg
            aria-hidden="true"
            class="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </header>

      @if (menuAberto()) {
        <button
          type="button"
          class="drawer-scrim"
          aria-label="Fechar menu"
          (click)="fecharMenu(true)"
        ></button>
      }

      <aside
        #drawer
        id="menu-lateral"
        class="app-drawer"
        [attr.aria-hidden]="menuAberto() || desktop() ? 'false' : 'true'"
      >
        <div class="flex h-full flex-col p-4">
          <a
            routerLink="/app"
            (click)="fecharMenu(false)"
            class="mb-6 hidden items-center gap-2 font-display text-xl font-bold text-texto no-underline min-[1100px]:flex"
          >
            <span
              class="grid h-9 w-9 place-items-center rounded-lg bg-marca text-sobre-marca"
              aria-hidden="true"
              >V</span
            >
            VendasIA
          </a>
          <nav aria-label="Painel" class="flex flex-1 flex-col gap-1">
            @for (i of itens; track i.rota) {
              <a
                [routerLink]="i.rota"
                routerLinkActive="nav-ativo"
                [routerLinkActiveOptions]="{ exact: i.exato }"
                (click)="fecharMenu(!desktop())"
                class="nav-link"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <use [attr.href]="'#' + i.icone" /></svg
                >{{ i.rotulo }}
              </a>
            }
            @if (auth.ehAdmin()) {
              <a
                routerLink="/app/admin"
                routerLinkActive="nav-ativo"
                (click)="fecharMenu(!desktop())"
                class="nav-link"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <use href="#nav-admin" /></svg
                >Cadastro teste
              </a>
            }
          </nav>
          <div class="space-y-3 border-t border-borda pt-4">
            <app-seletor-tema />
            <p class="truncate text-sm">
              <span class="font-semibold">{{ auth.usuario()?.nome }}</span
              ><br /><span class="text-suave">{{ auth.usuario()?.email }}</span>
            </p>
            <button
              type="button"
              class="btn-secundario w-full"
              (click)="auth.logout()"
            >
              Sair
            </button>
          </div>
        </div>
      </aside>

      <main id="principal" class="app-main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: [
    `
      .app-layout {
        min-height: 100dvh;
      }
      .mobile-header {
        position: sticky;
        top: 0;
        z-index: 30;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        border-bottom: 1px solid rgb(var(--borda));
        background: rgb(var(--superficie));
        padding: max(0.75rem, env(safe-area-inset-top)) 1rem 0.75rem;
      }
      .app-drawer {
        display: none;
        position: fixed;
        inset: 0 auto 0 0;
        z-index: 50;
        width: min(86vw, 320px);
        overflow-y: auto;
        border-right: 1px solid rgb(var(--borda));
        background: rgb(var(--superficie));
        padding-bottom: env(safe-area-inset-bottom);
      }
      .drawer-scrim {
        position: fixed;
        inset: 0;
        z-index: 40;
        width: 100%;
        height: 100%;
        border: 0;
        background: rgb(0 0 0 / 0.42);
      }
      .app-drawer:where([aria-hidden='false']) {
        display: block;
      }
      .app-main {
        min-width: 0;
        max-width: 1344px;
        margin-inline: auto;
        padding: 1.5rem 1rem max(1.5rem, env(safe-area-inset-bottom));
      }
      .nav-link {
        display: flex;
        min-height: 44px;
        align-items: center;
        gap: 0.75rem;
        border: 0;
        border-left: 3px solid transparent;
        border-radius: 6px;
        padding: 0.5rem 0.75rem;
        color: rgb(var(--texto-suave));
        text-decoration: none;
      }
      .nav-link:hover {
        background: rgb(var(--superficie-2));
        color: rgb(var(--texto));
        text-decoration: none;
      }
      .nav-link svg {
        width: 20px;
        height: 20px;
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.7;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .nav-ativo {
        border-left-color: rgb(var(--marca));
        background: rgb(var(--marca) / 0.1);
        color: rgb(var(--marca-forte));
        font-weight: 600;
      }
      .skip-link {
        position: fixed;
        z-index: 60;
        top: 1rem;
        left: 1rem;
        transform: translateY(-200%);
        border-radius: 8px;
        background: rgb(var(--superficie));
        padding: 0.75rem 1rem;
        color: rgb(var(--texto));
      }
      .skip-link:focus {
        transform: translateY(0);
      }
      @media (min-width: 768px) {
        .app-main {
          padding-inline: 1.5rem;
        }
      }
      @media (min-width: 1100px) {
        .app-layout {
          display: grid;
          grid-template-columns: 250px minmax(0, 1fr);
        }
        .mobile-header,
        .drawer-scrim {
          display: none;
        }
        .app-drawer,
        .app-drawer:where([aria-hidden='true']) {
          display: block;
          position: sticky;
          top: 0;
          width: auto;
          height: 100dvh;
        }
        .app-main {
          width: 100%;
          padding: 2rem;
        }
      }
      @media (max-width: 360px) {
        .app-main {
          padding-inline: 0.75rem;
        }
      }
    `,
  ],
})
export class AppShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly menuAberto = signal(false);
  protected readonly desktop = signal(
    typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1100px)').matches,
  );
  @ViewChild('menuButton') private menuButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('drawer') private drawer?: ElementRef<HTMLElement>;

  protected readonly itens = [
    {
      rota: '/app/ia',
      rotulo: 'Assistente Virtual',
      icone: 'nav-message',
      exato: false,
    },
    {
      rota: '/app/clientes',
      rotulo: 'Clientes',
      icone: 'nav-users',
      exato: false,
    },
    {
      rota: '/app/vendas/nova',
      rotulo: 'Venda manual',
      icone: 'nav-receipt',
      exato: false,
    },
    {
      rota: '/app/catalogo',
      rotulo: 'Catálogo',
      icone: 'nav-box',
      exato: false,
    },
    {
      rota: '/app/conta',
      rotulo: 'Minha conta',
      icone: 'nav-settings',
      exato: false,
    },
  ];

  @HostListener('window:resize')
  protected atualizarViewport(): void {
    this.desktop.set(window.matchMedia('(min-width: 1100px)').matches);
    if (this.desktop()) this.menuAberto.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  protected controlarTeclado(event: KeyboardEvent): void {
    if (!this.menuAberto() || this.desktop()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.fecharMenu(true);
      return;
    }
    if (event.key !== 'Tab') return;
    const alvos = Array.from(
      this.drawer?.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter((el) => el.getClientRects().length > 0);
    if (!alvos.length) return;
    const primeiro = alvos[0];
    const ultimo = alvos[alvos.length - 1];
    if (event.shiftKey && document.activeElement === primeiro) {
      event.preventDefault();
      ultimo.focus();
    } else if (!event.shiftKey && document.activeElement === ultimo) {
      event.preventDefault();
      primeiro.focus();
    }
  }

  protected alternarMenu(): void {
    if (this.menuAberto()) {
      this.fecharMenu(true);
      return;
    }
    this.menuAberto.set(true);
    requestAnimationFrame(() =>
      this.drawer?.nativeElement
        .querySelector<HTMLElement>('.nav-link')
        ?.focus(),
    );
  }

  protected fecharMenu(restaurarFoco: boolean): void {
    this.menuAberto.set(false);
    if (restaurarFoco)
      requestAnimationFrame(() => this.menuButton?.nativeElement.focus());
  }
}
