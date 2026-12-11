import { Component, effect, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { errosPorCampo, mensagemDeErro } from '../../core/api.service';
import { ClienteEntrada, TipoPessoa } from '../../core/modelos';
import { formatarDocumento } from '../../shared/formato';

/** Formulário de cliente (criação e edição). O pai faz a chamada e devolve o erro, se houver. */
@Component({
  selector: 'app-form-cliente',
  imports: [ReactiveFormsModule],
  template: `
    <form class="grid gap-4 sm:grid-cols-2" [formGroup]="form" (ngSubmit)="enviar()" novalidate>
      <fieldset class="sm:col-span-2">
        <legend class="rotulo">Tipo de pessoa</legend>
        <div class="flex gap-3">
          @for (t of ['PF', 'PJ']; track t) {
            <label class="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-borda px-4 has-[:checked]:border-marca has-[:checked]:bg-sol/15">
              <input type="radio" formControlName="tipoPessoa" [value]="t" /> {{ t === 'PF' ? 'Pessoa física' : 'Pessoa jurídica' }}
            </label>
          }
        </div>
      </fieldset>
      <div class="sm:col-span-2">
        <label class="rotulo" [for]="id + '-nome'">{{ form.controls.tipoPessoa.value === 'PJ' ? 'Razão social' : 'Nome completo' }}</label>
        <input class="campo" [id]="id + '-nome'" formControlName="nomeOuRazaoSocial" maxlength="200" />
        @if (erro('nomeourazaosocial')) { <p class="erro-campo">{{ erro('nomeourazaosocial') }}</p> }
      </div>
      <div>
        <label class="rotulo" [for]="id + '-doc'">{{ form.controls.tipoPessoa.value === 'PJ' ? 'CNPJ' : 'CPF' }}</label>
        <input class="campo" [id]="id + '-doc'" formControlName="documento" inputmode="numeric" />
        @if (erro('documento')) { <p class="erro-campo">{{ erro('documento') }}</p> }
      </div>
      <div>
        <label class="rotulo" [for]="id + '-tel'">Telefone</label>
        <input class="campo" [id]="id + '-tel'" type="tel" formControlName="telefone" placeholder="(11) 99999-8888" />
        @if (erro('telefone')) { <p class="erro-campo">{{ erro('telefone') }}</p> }
      </div>
      <div>
        <label class="rotulo" [for]="id + '-email'">E-mail</label>
        <input class="campo" [id]="id + '-email'" type="email" formControlName="email" />
        @if (erro('email')) { <p class="erro-campo">{{ erro('email') }}</p> }
      </div>
      <div>
        <label class="rotulo" [for]="id + '-end'">Endereço</label>
        <input class="campo" [id]="id + '-end'" formControlName="endereco" maxlength="300" />
      </div>
      <div class="sm:col-span-2">
        <label class="rotulo" [for]="id + '-obs'">Observações</label>
        <textarea class="campo" [id]="id + '-obs'" rows="2" formControlName="observacoes" maxlength="1000"></textarea>
      </div>
      @if (mensagem()) { <p class="erro-campo sm:col-span-2" role="alert">{{ mensagem() }}</p> }
      <div class="flex gap-2 sm:col-span-2">
        <button class="btn-primario" [disabled]="form.invalid || salvando()">{{ salvando() ? 'Salvando…' : rotuloSalvar() }}</button>
        <button type="button" class="btn-fantasma" (click)="cancelar.emit()">Cancelar</button>
      </div>
    </form>
  `,
})
export class FormClienteComponent {
  private static seq = 0;
  protected readonly id = `fc${++FormClienteComponent.seq}`;

  readonly inicial = input<ClienteEntrada | null>(null);
  readonly rotuloSalvar = input('Salvar');
  readonly salvar = output<ClienteEntrada>();
  readonly cancelar = output<void>();

  protected readonly salvando = signal(false);
  protected readonly mensagem = signal<string | null>(null);
  private readonly errosApi = signal<Record<string, string>>({});

  protected readonly form = inject(NonNullableFormBuilder).group({
    tipoPessoa: ['PF' as TipoPessoa, Validators.required],
    nomeOuRazaoSocial: ['', [Validators.required, Validators.maxLength(200)]],
    documento: [''],
    telefone: [''],
    email: ['', Validators.email],
    endereco: [''],
    observacoes: [''],
  });

  constructor() {
    effect(() => {
      const c = this.inicial();
      if (c) {
        this.form.setValue({
          tipoPessoa: c.tipoPessoa, nomeOuRazaoSocial: c.nomeOuRazaoSocial, documento: formatarDocumento(c.documento).replace('—', ''),
          telefone: c.telefone ?? '', email: c.email ?? '', endereco: c.endereco ?? '', observacoes: c.observacoes ?? '',
        });
      }
    });
  }

  protected erro(campo: string): string | undefined {
    return this.errosApi()[campo];
  }

  protected enviar(): void {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const vazio = (s: string) => (s.trim() ? s.trim() : null);
    this.salvando.set(true);
    this.mensagem.set(null);
    this.errosApi.set({});
    this.salvar.emit({
      tipoPessoa: v.tipoPessoa, nomeOuRazaoSocial: v.nomeOuRazaoSocial.trim(), documento: vazio(v.documento), telefone: vazio(v.telefone),
      email: vazio(v.email), endereco: vazio(v.endereco), observacoes: vazio(v.observacoes),
    });
  }

  /** Chamado pelo pai quando a API responde (erro mantém os campos preenchidos). */
  concluir(erro?: unknown): void {
    this.salvando.set(false);
    if (erro) {
      this.mensagem.set(mensagemDeErro(erro));
      this.errosApi.set(errosPorCampo(erro));
    }
  }
}
