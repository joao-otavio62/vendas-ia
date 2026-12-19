import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Usuario } from '../../core/modelos';
import { SeletorTemaComponent } from '../../shared/seletor-tema.component';
import { formatarTelefone } from '../../shared/formato';

@Component({
  selector: 'app-conta',
  imports: [ReactiveFormsModule, SeletorTemaComponent],
  template: `
    <h1 class="text-3xl font-extrabold">Minha conta</h1>
    <p class="mt-1 text-suave">Preferências e informações da sua conta.</p>
    <div class="mt-6 grid max-w-3xl gap-4">
      <section class="cartao" aria-labelledby="t-whats">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="t-whats" class="text-lg font-bold">WhatsApp vinculado</h2>
            <p class="mt-1 text-sm text-suave">As mensagens recebidas neste número podem ser associadas à sua conta.</p>
          </div>
          <p class="text-sm">
            <span class="text-suave">Status: </span>
            <strong>{{ auth.usuario()?.telefoneWhatsApp ? 'Vinculado' : 'Não vinculado' }}</strong>
            @if (auth.usuario()?.telefoneWhatsApp) { <span class="text-suave"> · {{ tel(auth.usuario()?.telefoneWhatsApp) }}</span> }
          </p>
        </div>
        <form class="mt-4" [formGroup]="form" (ngSubmit)="salvar()" [attr.aria-busy]="salvando()">
          <div class="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <label for="whats" class="rotulo">Número de WhatsApp</label>
              <input id="whats" type="tel" class="campo" autocomplete="tel" placeholder="(11) 99999-8888" formControlName="telefone" />
            </div>
            <button type="submit" class="btn-primario w-full sm:w-auto" [disabled]="salvando()" [attr.aria-busy]="salvando()"
              [attr.aria-describedby]="feedback() ? 'feedback-whats' : null">
              {{ salvando() ? 'Salvando…' : 'Salvar' }}
            </button>
          </div>
          @if (feedback()) {
            <p id="feedback-whats"
              [class]="feedback()?.tipo === 'sucesso'
                ? 'mt-3 rounded-lg border border-sucesso bg-sucesso/10 p-3 text-sm text-sucesso'
                : 'mt-3 rounded-lg border border-perigo bg-perigo/10 p-3 text-sm text-perigo'"
              [attr.role]="feedback()?.tipo === 'erro' ? 'alert' : 'status'">{{ feedback()?.texto }}</p>
          }
        </form>
      </section>
      <section class="cartao" aria-labelledby="t-aparencia">
        <h2 id="t-aparencia" class="text-lg font-bold">Aparência</h2>
        <p class="mt-1 text-sm text-suave">Preferência salva apenas neste dispositivo.</p>
        <div class="mt-3"><app-seletor-tema /></div>
      </section>
      <section class="cartao text-sm" aria-labelledby="t-assinatura">
        <h2 id="t-assinatura" class="text-lg font-bold">Assinatura</h2>
        <dl class="mt-3 grid gap-3 sm:grid-cols-2">
          <div><dt class="text-suave">Plano</dt><dd class="font-semibold">{{ auth.usuario()?.plano ?? '—' }}</dd></div>
          <div><dt class="text-suave">Status</dt><dd class="font-semibold">{{ auth.usuario()?.statusAssinatura ?? '—' }}</dd></div>
        </dl>
      </section>
    </div>
  `,
})
export class ContaComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  protected readonly tel = formatarTelefone;
  protected readonly salvando = signal(false);
  protected readonly feedback = signal<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    telefone: [formatarTelefone(this.auth.usuario()?.telefoneWhatsApp).replace('—', '')],
  });

  protected salvar(): void {
    this.salvando.set(true);
    this.feedback.set(null);
    this.api.atualizarWhatsApp(this.form.getRawValue().telefone.trim() || null).subscribe({
      next: (u) => {
        this.auth.atualizarUsuario(u);
        this.feedback.set({ tipo: 'sucesso', texto: u.telefoneWhatsApp ? 'WhatsApp vinculado.' : 'WhatsApp desvinculado.' });
        this.salvando.set(false);
      },
      error: (e) => {
        this.feedback.set({ tipo: 'erro', texto: mensagemDeErro(e) });
        this.salvando.set(false);
      },
    });
  }
}

/** Aba "Cadastro Teste" — exclusiva para Admin (rota protegida no front E no back). */
@Component({
  selector: 'app-admin',
  imports: [ReactiveFormsModule],
  template: `
    <p class="selo">Área administrativa · ambiente interno</p>
    <h1 class="mt-2 text-3xl font-extrabold">Contas de demonstração</h1>
    <p class="mt-1 max-w-2xl text-suave">Crie contas de teste já ativas para avaliação. Senhas não são exibidas na lista.</p>
    <div class="mt-6 grid items-start gap-4 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
      <section class="cartao" aria-labelledby="t-criar-conta">
        <h2 id="t-criar-conta" class="text-lg font-bold">Criar conta ativa</h2>
        <form class="mt-4 space-y-4" [formGroup]="form" (ngSubmit)="criar()" [attr.aria-busy]="salvando()" novalidate>
          <div>
            <label class="rotulo" for="a-nome">Nome</label>
            <input id="a-nome" class="campo" autocomplete="name" formControlName="nome" />
          </div>
          <div>
            <label class="rotulo" for="a-email">E-mail</label>
            <input id="a-email" type="email" class="campo" formControlName="email" autocomplete="off" />
          </div>
          <div>
            <label class="rotulo" for="a-senha">Senha</label>
            <input id="a-senha" type="password" class="campo" formControlName="senha" autocomplete="new-password" aria-describedby="dica-senha-admin" />
            <p id="dica-senha-admin" class="mt-1 text-xs text-suave">Mínimo de 10 caracteres, com letras e números.</p>
          </div>
          <div>
            <label class="rotulo" for="a-whats">WhatsApp (opcional)</label>
            <input id="a-whats" type="tel" class="campo" autocomplete="tel" formControlName="telefoneWhatsApp" />
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <button type="submit" class="btn-primario" [disabled]="form.invalid || salvando()" [attr.aria-busy]="salvando()"
              [attr.aria-describedby]="feedbackCriacao() ? 'feedback-criacao' : null">
              {{ salvando() ? 'Criando conta…' : 'Criar conta ativa' }}
            </button>
            @if (feedbackCriacao()) {
              <p id="feedback-criacao" class="text-sm" [class.text-sucesso]="feedbackCriacao()?.tipo === 'sucesso'"
                [class.text-perigo]="feedbackCriacao()?.tipo === 'erro'"
                [attr.role]="feedbackCriacao()?.tipo === 'erro' ? 'alert' : 'status'">{{ feedbackCriacao()?.texto }}</p>
            }
          </div>
        </form>
      </section>
      <section class="cartao min-w-0" aria-labelledby="t-contas" [attr.aria-busy]="carregandoLista()">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="t-contas" class="text-lg font-bold">Lista de contas</h2>
          @if (carregandoLista() && contas().length) { <span class="text-sm text-suave" role="status">Atualizando…</span> }
        </div>
        @if (carregandoLista() && !contas().length) {
          <p class="mt-3 text-sm text-suave" role="status">Carregando contas…</p>
        }
        @if (erroLista()) {
          <div class="mt-3 rounded-lg border border-perigo/50 bg-perigo/10 p-3">
            <p class="text-sm text-perigo" role="alert">{{ erroLista() }}</p>
            <button type="button" class="btn-secundario mt-2" (click)="carregar()" [disabled]="carregandoLista()">
              {{ carregandoLista() ? 'Carregando…' : 'Tentar novamente' }}
            </button>
          </div>
        }
        @if (contas().length) {
          <ul class="mt-3 divide-y divide-borda text-sm">
            @for (c of contas(); track c.id) {
              <li class="flex min-w-0 flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div class="min-w-0">
                  <strong class="block break-words">{{ c.nome }}</strong>
                  <span class="block break-all text-suave">{{ c.email }}</span>
                </div>
                <span class="shrink-0 text-suave">{{ tel(c.telefoneWhatsApp) }}</span>
              </li>
            }
          </ul>
        } @else if (!carregandoLista() && !erroLista()) {
          <p class="mt-3 rounded-lg bg-superficie-2 p-3 text-sm text-suave" role="status">Nenhuma conta de demonstração cadastrada.</p>
        }
      </section>
    </div>
  `,
})
export class AdminComponent {
  private readonly api = inject(ApiService);
  protected readonly tel = formatarTelefone;
  protected readonly contas = signal<Usuario[]>([]);
  protected readonly carregandoLista = signal(false);
  protected readonly erroLista = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly feedbackCriacao = signal<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    nome: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required, Validators.minLength(10)]],
    telefoneWhatsApp: [''],
  });

  constructor() {
    this.carregar();
  }

  protected criar(): void {
    if (this.form.invalid || this.salvando()) return;
    this.salvando.set(true);
    this.feedbackCriacao.set(null);
    const v = this.form.getRawValue();
    this.api.criarContaTeste({ ...v, telefoneWhatsApp: v.telefoneWhatsApp || null }).subscribe({
      next: (u) => {
        this.feedbackCriacao.set({ tipo: 'sucesso', texto: `Conta ${u.email} criada e ativa.` });
        this.form.reset();
        this.salvando.set(false);
        this.carregar();
      },
      error: (e) => {
        this.feedbackCriacao.set({ tipo: 'erro', texto: mensagemDeErro(e) });
        this.salvando.set(false);
      },
    });
  }

  protected carregar(): void {
    this.carregandoLista.set(true);
    this.erroLista.set(null);
    this.api.contasTeste().subscribe({
      next: (c) => {
        this.contas.set(c);
        this.carregandoLista.set(false);
      },
      error: (e: unknown) => {
        this.erroLista.set(mensagemDeErro(e));
        this.carregandoLista.set(false);
      },
    });
  }
}
