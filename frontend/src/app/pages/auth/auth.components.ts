import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, errosPorCampo, mensagemDeErro } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Plano } from '../../core/modelos';
import { formatarMoeda } from '../../shared/formato';

/** Moldura visual comum às telas de autenticação. */
@Component({
  selector: 'app-moldura-auth',
  imports: [RouterLink],
  template: `
    <main class="grid min-h-screen place-items-center bg-fundo px-4 py-10">
      <div class="w-full max-w-md">
        <a routerLink="/" class="mb-6 flex items-center justify-center gap-2 font-display text-2xl font-extrabold text-texto no-underline">
          <span class="grid h-10 w-10 place-items-center rounded-lg bg-marca text-sobre-marca" aria-hidden="true">V</span>
          VendasIA
        </a>
        <div class="cartao p-6 sm:p-8">
          <h1 class="text-2xl font-extrabold">{{ titulo() }}</h1>
          <ng-content />
        </div>
      </div>
    </main>
  `,
})
export class MolduraAuthComponent {
  readonly titulo = input.required<string>();
}

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, MolduraAuthComponent],
  template: `
    <app-moldura-auth titulo="Entrar">
      @if (expirou) { <p class="mt-3 rounded-xl bg-sol/20 p-3 text-sm">Sua sessão expirou. Entre novamente.</p> }
      <form class="mt-6 space-y-4" [formGroup]="form" (ngSubmit)="entrar()" novalidate>
        <div>
          <label class="rotulo" for="email">E-mail</label>
          <input id="email" type="email" autocomplete="email" class="campo" formControlName="email"
            [attr.aria-invalid]="form.controls.email.invalid && form.controls.email.touched ? 'true' : null"
            [attr.aria-describedby]="form.controls.email.invalid && form.controls.email.touched ? 'erro-email' : null" />
          @if (form.controls.email.invalid && form.controls.email.touched) { <p id="erro-email" class="erro-campo">Informe um e-mail válido.</p> }
        </div>
        <div>
          <label class="rotulo" for="senha">Senha</label>
          <input id="senha" type="password" autocomplete="current-password" class="campo" formControlName="senha"
            [attr.aria-invalid]="form.controls.senha.invalid && form.controls.senha.touched ? 'true' : null"
            [attr.aria-describedby]="form.controls.senha.invalid && form.controls.senha.touched ? 'erro-senha' : null" />
          @if (form.controls.senha.invalid && form.controls.senha.touched) { <p id="erro-senha" class="erro-campo">Informe sua senha.</p> }
        </div>
        @if (erro()) { <p class="erro-campo" role="alert">{{ erro() }}</p> }
        <button class="btn-primario w-full" [disabled]="enviando() || form.invalid" [attr.aria-busy]="enviando()">
          {{ enviando() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
      <p class="mt-6 text-center text-sm text-suave">Ainda não tem conta? <a routerLink="/" fragment="planos">Conheça os planos</a></p>
    </app-moldura-auth>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', Validators.required],
  });
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly expirou = this.rota.snapshot.queryParamMap.has('expirou');

  protected entrar(): void {
    if (this.form.invalid) return;
    this.enviando.set(true);
    this.erro.set(null);
    const { email, senha } = this.form.getRawValue();
    this.auth.login(email, senha).subscribe({
      next: () => {
        const voltar = this.rota.snapshot.queryParamMap.get('voltar');
        // Só aceita caminhos internos (evita open redirect).
        void this.router.navigateByUrl(voltar?.startsWith('/app') ? voltar : '/app');
      },
      error: (e) => {
        // Mantém o que foi digitado; limpa só a senha.
        this.form.controls.senha.reset();
        this.erro.set(mensagemDeErro(e));
        this.enviando.set(false);
      },
    });
  }
}

@Component({
  selector: 'app-cadastro',
  imports: [ReactiveFormsModule, RouterLink, MolduraAuthComponent],
  template: `
    <app-moldura-auth titulo="Criar sua conta">
      <p class="mt-2 text-sm text-suave">Depois do cadastro você vai para o pagamento seguro. O acesso é liberado quando o pagamento for confirmado.</p>
      <form class="mt-6 space-y-4" [formGroup]="form" (ngSubmit)="enviar()" novalidate>
        <fieldset>
          <legend class="rotulo">Plano</legend>
          @if (carregandoPlanos()) {
            <p class="text-sm text-suave" role="status">Carregando planos…</p>
          } @else if (erroPlanos()) {
            <p class="text-sm text-perigo" role="alert">{{ erroPlanos() }}</p>
            <button type="button" class="btn-secundario mt-2" (click)="carregarPlanos()">Tentar novamente</button>
          } @else if (!planos().length) {
            <p class="text-sm text-suave" role="status">Nenhum plano disponível no momento.</p>
          } @else {
            <div class="grid gap-2 sm:grid-cols-2">
              @for (p of planos(); track p.codigo) {
                <label class="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-borda-controle p-3 has-[:checked]:border-marca has-[:checked]:bg-superficie-2">
                  <input type="radio" formControlName="plano" [value]="p.codigo" class="accent-[rgb(var(--marca))]" />
                  <span><strong>{{ p.nome }}</strong><br /><span class="text-sm text-suave">{{ moeda(p.precoMensal) }}/mês</span></span>
                </label>
              }
            </div>
          }
        </fieldset>
        <div>
          <label class="rotulo" for="nome">Nome completo</label>
          <input id="nome" class="campo" autocomplete="name" formControlName="nome" />
        </div>
        <div>
          <label class="rotulo" for="email">E-mail</label>
          <input id="email" type="email" class="campo" autocomplete="email" formControlName="email"
            [attr.aria-invalid]="erros()['email'] ? 'true' : null" [attr.aria-describedby]="erros()['email'] ? 'erro-email' : null" />
          @if (erros()['email']) { <p id="erro-email" class="erro-campo" role="alert">{{ erros()['email'] }}</p> }
        </div>
        <div>
          <label class="rotulo" for="senha">Senha</label>
          <input id="senha" type="password" class="campo" autocomplete="new-password" formControlName="senha" aria-describedby="dica-senha" />
          <p id="dica-senha" class="mt-1 text-xs text-suave">Mínimo de 10 caracteres, com letras e números.</p>
          @if (erros()['senha']) { <p id="erro-senha" class="erro-campo" role="alert">{{ erros()['senha'] }}</p> }
        </div>
        <div>
          <label class="rotulo" for="whats">WhatsApp (opcional)</label>
          <input id="whats" type="tel" class="campo" autocomplete="tel" placeholder="(11) 99999-8888" formControlName="telefoneWhatsApp" />
        </div>
        @if (erro()) { <p class="erro-campo" role="alert">{{ erro() }}</p> }
        <button class="btn-primario w-full" [disabled]="enviando() || form.invalid || !planos().length || carregandoPlanos()" [attr.aria-busy]="enviando()">
          {{ enviando() ? 'Preparando checkout seguro…' : 'Continuar para o pagamento' }}
        </button>
      </form>
      <p class="mt-6 text-center text-sm text-suave">Já tem conta? <a routerLink="/login">Entrar</a></p>
    </app-moldura-auth>
  `,
})
export class CadastroComponent {
  private readonly api = inject(ApiService);
  protected readonly moeda = formatarMoeda;
  protected readonly planos = signal<Plano[]>([]);
  protected readonly carregandoPlanos = signal(false);
  protected readonly erroPlanos = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly erros = signal<Record<string, string>>({});

  protected readonly form = inject(NonNullableFormBuilder).group({
    plano: [inject(ActivatedRoute).snapshot.queryParamMap.get('plano') ?? 'profissional', Validators.required],
    nome: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required, Validators.minLength(10), Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)]],
    telefoneWhatsApp: [''],
  });

  constructor() {
    this.carregarPlanos();
  }

  protected carregarPlanos(): void {
    this.carregandoPlanos.set(true);
    this.erroPlanos.set(null);
    this.api.planos().subscribe({
      next: (p) => {
        this.planos.set(p);
        this.carregandoPlanos.set(false);
        if (p.length && !p.some((plano) => plano.codigo === this.form.controls.plano.value)) {
          this.form.controls.plano.setValue(p[0].codigo);
        }
      },
      error: (e: unknown) => { this.erroPlanos.set(mensagemDeErro(e)); this.carregandoPlanos.set(false); },
    });
  }

  protected enviar(): void {
    if (this.form.invalid) return;
    this.enviando.set(true);
    this.erro.set(null);
    this.erros.set({});
    const v = this.form.getRawValue();
    this.api.preCadastro({ ...v, telefoneWhatsApp: v.telefoneWhatsApp || null }).subscribe({
      next: (r) => window.location.assign(r.checkoutUrl),
      error: (e) => {
        this.erro.set(mensagemDeErro(e));
        this.erros.set(errosPorCampo(e));
        this.enviando.set(false);
      },
    });
  }
}

@Component({
  selector: 'app-assinatura',
  imports: [RouterLink, MolduraAuthComponent],
  template: `
    <app-moldura-auth [titulo]="titulo">
      <p class="mt-3 text-suave">{{ texto }}</p>
      @if (simulado) {
        <div class="mt-4 rounded-xl border border-sol bg-sol/15 p-3 text-sm">
          <p class="font-semibold">Ambiente de desenvolvimento</p>
          <p>Nenhuma cobrança foi feita. Para ativar a conta, simule o webhook assinado:</p>
          <code class="mt-2 block break-all rounded-lg bg-superficie p-2 text-xs">./backend/scripts/simular-webhook-pagamento.sh {{ vendedor }}</code>
        </div>
      }
      <a routerLink="/login" class="btn-primario mt-6 w-full">Ir para o login</a>
    </app-moldura-auth>
  `,
})
export class AssinaturaComponent {
  private readonly rota = inject(ActivatedRoute);
  private readonly tipo = this.rota.snapshot.data['tipo'] as 'sucesso' | 'cancelada' | 'simulada';
  protected readonly simulado = this.tipo === 'simulada';
  protected readonly vendedor = this.rota.snapshot.queryParamMap.get('vendedor') ?? '<vendedorId>';
  protected readonly titulo =
    this.tipo === 'cancelada' ? 'Pagamento não concluído' : this.tipo === 'simulada' ? 'Checkout simulado' : 'Pagamento recebido';
  protected readonly texto =
    this.tipo === 'cancelada'
      ? 'Você pode tentar de novo quando quiser — seus dados ficaram salvos.'
      : this.tipo === 'simulada'
        ? 'O gateway real está desligado neste ambiente.'
        : 'Assim que o gateway confirmar o pagamento (leva alguns segundos), seu acesso é liberado.';
}
