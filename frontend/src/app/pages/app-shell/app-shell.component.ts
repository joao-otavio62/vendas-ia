import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { SeletorTemaComponent } from '../../shared/seletor-tema.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SeletorTemaComponent],
  template: `
    <a href="#principal" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-superficie focus:p-3">Pular para o conteúdo</a>
    <div class="min-h-screen md:grid md:grid-cols-[250px_1fr]">
      <header class="sticky top-0 z-30 flex items-center justify-between border-b border-borda bg-superficie px-4 py-3 md:hidden">
        <span class="font-display text-lg font-extrabold">VendasIA</span>
        <button type="button" class="btn-fantasma min-h-11 px-3" (click)="menuAberto.set(!menuAberto())"
          [attr.aria-expanded]="menuAberto()" aria-controls="menu-lateral">☰ <span class="sr-only">Menu</span></button>
      </header>

      <aside id="menu-lateral" class="border-r border-borda bg-superficie md:sticky md:top-0 md:block md:h-screen"
        [class.hidden]="!menuAberto()">
        <div class="flex h-full flex-col p-4">
          <a routerLink="/app" class="mb-6 hidden items-center gap-2 font-display text-xl font-extrabold text-texto no-underline md:flex">
            <span class="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sol to-marca text-sobre-marca" aria-hidden="true">V</span>
            VendasIA
          </a>
          <nav aria-label="Painel" class="flex flex-1 flex-col gap-1" (click)="menuAberto.set(false)">
            @for (i of itens; track i.rota) {
              <a [routerLink]="i.rota" routerLinkActive="!bg-sol/25 !text-texto font-semibold" [routerLinkActiveOptions]="{ exact: i.exato }"
                 class="flex min-h-11 items-center gap-3 rounded-xl px-3 text-suave no-underline hover:bg-superficie-2 hover:no-underline">
                <span aria-hidden="true">{{ i.icone }}</span>{{ i.rotulo }}
              </a>
            }
            @if (auth.ehAdmin()) {
              <a routerLink="/app/admin" routerLinkActive="!bg-sol/25 !text-texto font-semibold"
                 class="flex min-h-11 items-center gap-3 rounded-xl px-3 text-suave no-underline hover:bg-superficie-2 hover:no-underline">
                <span aria-hidden="true">🛠️</span>Cadastro teste
              </a>
            }
          </nav>
          <div class="space-y-3 border-t border-borda pt-4">
            <app-seletor-tema />
            <p class="truncate text-sm"><span class="font-semibold">{{ auth.usuario()?.nome }}</span><br /><span class="text-suave">{{ auth.usuario()?.email }}</span></p>
            <button type="button" class="btn-secundario w-full" (click)="auth.logout()">Sair</button>
          </div>
        </div>
      </aside>

      <main id="principal" class="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AppShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly menuAberto = signal(false);
  protected readonly itens = [
    { rota: '/app/ia', rotulo: 'Cadastro com IA', icone: '✨', exato: false },
    { rota: '/app/clientes', rotulo: 'Clientes', icone: '👥', exato: false },
    { rota: '/app/vendas/nova', rotulo: 'Venda manual', icone: '🧾', exato: false },
    { rota: '/app/catalogo', rotulo: 'Catálogo', icone: '📦', exato: false },
    { rota: '/app/conta', rotulo: 'Minha conta', icone: '⚙️', exato: false },
  ];
}
