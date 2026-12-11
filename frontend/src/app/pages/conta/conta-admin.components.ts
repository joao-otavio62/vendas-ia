import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Usuario } from '../../core/modelos';
import { SeletorTemaComponent } from '../../shared/seletor-tema.component';
import { formatarData, formatarTelefone } from '../../shared/formato';

@Component({
  selector: 'app-conta',
  imports: [ReactiveFormsModule, SeletorTemaComponent],
  template: `
    <h1 class="text-3xl font-extrabold">Minha conta</h1>
    <div class="mt-6 grid max-w-3xl gap-6">
      <section class="cartao" aria-labelledby="t-whats">
        <h2 id="t-whats" class="text-lg font-bold">WhatsApp vinculado</h2>
        <p class="mt-1 text-sm text-suave">As mensagens que chegarem deste número ao WhatsApp oficial da plataforma serão registradas na sua conta.</p>
        <form class="mt-4 flex flex-wrap gap-2" [formGroup]="form" (ngSubmit)="salvar()">
          <label for="whats" class="sr-only">Número de WhatsApp</label>
          <input id="whats" type="tel" class="campo max-w-xs" placeholder="(11) 99999-8888" formControlName="telefone" />
          <button class="btn-primario" [disabled]="salvando()">Salvar</button>
        </form>
        @if (msg()) { <p class="mt-2 text-sm" role="status">{{ msg() }}</p> }
      </section>
      <section class="cartao" aria-labelledby="t-aparencia">
        <h2 id="t-aparencia" class="text-lg font-bold">Aparência</h2>
        <p class="mt-1 text-sm text-suave">Preferência salva apenas neste dispositivo.</p>
        <div class="mt-3"><app-seletor-tema /></div>
      </section>
      <section class="cartao text-sm" aria-labelledby="t-assinatura">
        <h2 id="t-assinatura" class="text-lg font-bold">Assinatura</h2>
        <p class="mt-2">Plano: <strong>{{ auth.usuario()?.plano ?? '—' }}</strong> · Status: <strong>{{ auth.usuario()?.statusAssinatura }}</strong></p>
      </section>
    </div>
  `,
})
export class ContaComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  protected readonly salvando = signal(false);
  protected readonly msg = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    telefone: [formatarTelefone(this.auth.usuario()?.telefoneWhatsApp).replace('—', '')],
  });

  protected salvar(): void {
    this.salvando.set(true);
    this.api.atualizarWhatsApp(this.form.getRawValue().telefone.trim() || null).subscribe({
      next: (u) => { this.auth.atualizarUsuario(u); this.msg.set(u.telefoneWhatsApp ? 'WhatsApp vinculado.' : 'WhatsApp desvinculado.'); this.salvando.set(false); },
      error: (e) => { this.msg.set(mensagemDeErro(e)); this.salvando.set(false); },
    });
  }
}

/** Aba "Cadastro Teste" — exclusiva para Admin (rota protegida no front E no back). */
@Component({
  selector: 'app-admin',
  imports: [ReactiveFormsModule],
  template: `
    <h1 class="text-3xl font-extrabold">Cadastro teste</h1>
    <p class="mt-1 text-suave">Contas de demonstração já ativas, sem pagamento — para testes internos e avaliação.</p>
    <div class="mt-6 grid gap-6 xl:grid-cols-2">
      <form class="cartao space-y-4" [formGroup]="form" (ngSubmit)="criar()" novalidate>
        <div><label class="rotulo" for="a-nome">Nome</label><input id="a-nome" class="campo" formControlName="nome" /></div>
        <div><label class="rotulo" for="a-email">E-mail</label><input id="a-email" type="email" class="campo" formControlName="email" autocomplete="off" /></div>
        <div>
          <label class="rotulo" for="a-senha">Senha</label>
          <input id="a-senha" type="password" class="campo" formControlName="senha" autocomplete="new-password" />
          <p class="mt-1 text-xs text-suave">Mínimo de 10 caracteres, com letras e números.</p>
        </div>
        <div><label class="rotulo" for="a-whats">WhatsApp (opcional)</label><input id="a-whats" type="tel" class="campo" formControlName="telefoneWhatsApp" /></div>
        @if (msg()) { <p class="text-sm" role="status">{{ msg() }}</p> }
        <button class="btn-primario" [disabled]="form.invalid || salvando()">Criar conta ativa</button>
      </form>
      <section class="cartao overflow-x-auto" aria-labelledby="t-contas">
        <h2 id="t-contas" class="text-lg font-bold">Contas de demonstração</h2>
        <ul class="mt-3 divide-y divide-borda text-sm">
          @for (c of contas(); track c.id) {
            <li class="py-2"><strong>{{ c.nome }}</strong> · {{ c.email }} <span class="text-suave">{{ tel(c.telefoneWhatsApp) }}</span></li>
          } @empty { <li class="py-4 text-suave">Nenhuma conta criada.</li> }
        </ul>
      </section>
    </div>
  `,
})
export class AdminComponent {
  private readonly api = inject(ApiService);
  protected readonly tel = formatarTelefone;
  protected readonly data = formatarData;
  protected readonly contas = signal<Usuario[]>([]);
  protected readonly salvando = signal(false);
  protected readonly msg = signal<string | null>(null);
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
    this.salvando.set(true);
    const v = this.form.getRawValue();
    this.api.criarContaTeste({ ...v, telefoneWhatsApp: v.telefoneWhatsApp || null }).subscribe({
      next: (u) => { this.msg.set(`Conta ${u.email} criada e ativa.`); this.form.reset(); this.salvando.set(false); this.carregar(); },
      error: (e) => { this.msg.set(mensagemDeErro(e)); this.salvando.set(false); },
    });
  }

  private carregar(): void {
    this.api.contasTeste().subscribe((c) => this.contas.set(c));
  }
}
