import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { Produto, TipoProduto } from '../../core/modelos';
import { formatarMoeda } from '../../shared/formato';

@Component({
  selector: 'app-catalogo',
  imports: [ReactiveFormsModule, FormsModule],
  template: `
    <h1 class="text-3xl font-extrabold">Catálogo</h1>
    <p class="mt-1 text-suave">Categorias e produtos que a IA reconhece nas suas mensagens.</p>
    @if (erro()) { <p class="mt-4 rounded-xl border border-perigo/40 bg-perigo/10 p-3 text-sm text-perigo" role="alert">{{ erro() }}</p> }

    <div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section class="cartao" aria-labelledby="t-tipos">
        <h2 id="t-tipos" class="text-xl font-bold">Tipos de produto</h2>
        <form class="mt-4 flex gap-2" (ngSubmit)="criarTipo()">
          <label for="novo-tipo" class="sr-only">Nome do novo tipo</label>
          <input id="novo-tipo" class="campo" name="novoTipo" placeholder="Ex.: Bijuterias" maxlength="100" [(ngModel)]="novoTipo" />
          <button class="btn-primario shrink-0" [disabled]="!novoTipo.trim()">Adicionar</button>
        </form>
        <label class="mt-4 flex items-center gap-2 text-sm text-suave">
          <input type="checkbox" [ngModel]="verInativos()" (ngModelChange)="verInativos.set($event); carregar()" /> Mostrar inativos
        </label>
        <ul class="mt-3 divide-y divide-borda">
          @for (t of tipos(); track t.id) {
            <li class="flex items-center justify-between gap-2 py-3">
              <button type="button" class="min-h-11 flex-1 rounded-lg px-2 text-left hover:bg-superficie-2"
                [class.font-semibold]="filtroTipo() === t.id" (click)="filtroTipo.set(filtroTipo() === t.id ? null : t.id)"
                [attr.aria-pressed]="filtroTipo() === t.id">
                {{ t.nome }} <span class="selo ml-1">{{ t.quantidadeProdutos }}</span>
                @if (!t.ativo) { <span class="selo ml-1 text-perigo">inativo</span> }
              </button>
              <button type="button" class="btn-fantasma min-h-11 px-3 text-sm" (click)="alternarTipo(t)">{{ t.ativo ? 'Inativar' : 'Reativar' }}</button>
            </li>
          } @empty {
            <li class="py-6 text-center text-suave">Nenhum tipo cadastrado. Comece por aqui.</li>
          }
        </ul>
      </section>

      <section class="cartao" aria-labelledby="t-produtos">
        <h2 id="t-produtos" class="text-xl font-bold">Produtos {{ nomeFiltro() ? '— ' + nomeFiltro() : '' }}</h2>
        <form class="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_140px_auto]" [formGroup]="formProduto" (ngSubmit)="salvarProduto()">
          <div>
            <label for="p-tipo" class="rotulo">Tipo</label>
            <select id="p-tipo" class="campo" formControlName="tipoProdutoId">
              <option value="" disabled>Selecione…</option>
              @for (t of tiposAtivos(); track t.id) { <option [value]="t.id">{{ t.nome }}</option> }
            </select>
          </div>
          <div>
            <label for="p-nome" class="rotulo">Nome</label>
            <input id="p-nome" class="campo" formControlName="nome" maxlength="150" />
          </div>
          <div>
            <label for="p-preco" class="rotulo">Preço base (R$)</label>
            <input id="p-preco" type="number" min="0.01" step="0.01" inputmode="decimal" class="campo" formControlName="precoBase" />
          </div>
          <div class="flex items-end gap-2">
            <button class="btn-primario w-full" [disabled]="formProduto.invalid">{{ editando() ? 'Salvar' : 'Adicionar' }}</button>
            @if (editando()) { <button type="button" class="btn-fantasma" (click)="cancelarEdicao()">Cancelar</button> }
          </div>
        </form>

        <div class="mt-5 overflow-x-auto">
          <table class="w-full min-w-[520px] text-left text-sm">
            <thead class="text-suave"><tr><th class="py-2 font-medium">Produto</th><th class="font-medium">Tipo</th><th class="font-medium">Preço</th><th class="sr-only">Ações</th></tr></thead>
            <tbody class="divide-y divide-borda">
              @for (p of produtosFiltrados(); track p.id) {
                <tr [class.opacity-60]="!p.ativo">
                  <td class="py-3 font-medium">{{ p.nome }}</td>
                  <td>{{ p.tipoProdutoNome }}</td>
                  <td>{{ moeda(p.precoBase) }}</td>
                  <td class="whitespace-nowrap text-right">
                    <button type="button" class="btn-fantasma min-h-9 px-2 text-sm" (click)="editar(p)">Editar</button>
                    <button type="button" class="btn-fantasma min-h-9 px-2 text-sm" (click)="alternarProduto(p)">{{ p.ativo ? 'Inativar' : 'Reativar' }}</button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="py-6 text-center text-suave">Nenhum produto {{ nomeFiltro() ? 'neste tipo' : 'cadastrado' }}.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class CatalogoComponent {
  private readonly api = inject(ApiService);
  protected readonly moeda = formatarMoeda;
  protected readonly tipos = signal<TipoProduto[]>([]);
  protected readonly produtos = signal<Produto[]>([]);
  protected readonly filtroTipo = signal<string | null>(null);
  protected readonly verInativos = signal(false);
  protected readonly editando = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected novoTipo = '';

  protected readonly tiposAtivos = computed(() => this.tipos().filter((t) => t.ativo));
  protected readonly nomeFiltro = computed(() => this.tipos().find((t) => t.id === this.filtroTipo())?.nome ?? null);
  protected readonly produtosFiltrados = computed(() =>
    this.produtos().filter((p) => !this.filtroTipo() || p.tipoProdutoId === this.filtroTipo()));

  protected readonly formProduto = inject(NonNullableFormBuilder).group({
    tipoProdutoId: ['', Validators.required],
    nome: ['', [Validators.required, Validators.maxLength(150)]],
    precoBase: [0, [Validators.required, Validators.min(0.01)]],
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.api.tipos(this.verInativos()).subscribe({ next: (t) => this.tipos.set(t), error: (e) => this.erro.set(mensagemDeErro(e)) });
    this.api.produtos(null, this.verInativos()).subscribe({ next: (p) => this.produtos.set(p), error: (e) => this.erro.set(mensagemDeErro(e)) });
  }

  protected criarTipo(): void {
    const nome = this.novoTipo.trim();
    if (!nome) return;
    this.api.criarTipo(nome).subscribe({ next: () => { this.novoTipo = ''; this.erro.set(null); this.carregar(); }, error: (e) => this.erro.set(mensagemDeErro(e)) });
  }

  protected alternarTipo(t: TipoProduto): void {
    this.api.atualizarTipo(t.id, t.nome, !t.ativo).subscribe({ next: () => this.carregar(), error: (e) => this.erro.set(mensagemDeErro(e)) });
  }

  protected editar(p: Produto): void {
    this.editando.set(p.id);
    this.formProduto.setValue({ tipoProdutoId: p.tipoProdutoId, nome: p.nome, precoBase: p.precoBase });
  }

  protected cancelarEdicao(): void {
    this.editando.set(null);
    this.formProduto.reset({ tipoProdutoId: this.filtroTipo() ?? '', nome: '', precoBase: 0 });
  }

  protected salvarProduto(): void {
    if (this.formProduto.invalid) return;
    const v = this.formProduto.getRawValue();
    const id = this.editando();
    const atual = this.produtos().find((p) => p.id === id);
    const req = id ? this.api.atualizarProduto(id, { ...v, ativo: atual?.ativo ?? true }) : this.api.criarProduto(v);
    // Em caso de erro, o formulário mantém o que foi digitado.
    req.subscribe({ next: () => { this.erro.set(null); this.cancelarEdicao(); this.carregar(); }, error: (e) => this.erro.set(mensagemDeErro(e)) });
  }

  protected alternarProduto(p: Produto): void {
    this.api.atualizarProduto(p.id, { tipoProdutoId: p.tipoProdutoId, nome: p.nome, precoBase: p.precoBase, ativo: !p.ativo })
      .subscribe({ next: () => this.carregar(), error: (e) => this.erro.set(mensagemDeErro(e)) });
  }
}
