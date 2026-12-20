import { Component, computed, inject, signal } from '@angular/core';
import {
  FormControl, FormGroup, FormsModule, NonNullableFormBuilder, ReactiveFormsModule, ValidatorFn, Validators,
} from '@angular/forms';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { Produto, ProdutoAtualizacao, ProdutoEntrada, TipoProduto } from '../../core/modelos';
import { formatarMoeda } from '../../shared/formato';

const inteiroPositivo: ValidatorFn = (control) =>
  Number.isInteger(control.value) && control.value >= 1 ? null : { inteiroPositivo: true };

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
          <div>
            <label for="p-parcelas" class="rotulo">Quantidade de parcelas (obrigatório)</label>
            <input id="p-parcelas" type="number" min="1" step="1" inputmode="numeric" required aria-required="true" class="campo"
              formControlName="quantidadeParcelas"
              (input)="atualizarAvisoParcelasLegado()"
              [attr.aria-invalid]="erroQuantidadeParcelas() ? 'true' : null"
              [attr.aria-describedby]="erroQuantidadeParcelas() ? 'dica-p-parcelas erro-p-parcelas' : 'dica-p-parcelas'" />
            <p id="dica-p-parcelas" class="mt-1 text-xs text-suave">Informe um número inteiro igual ou maior que 1.</p>
            @if (editando() && produtoEmEdicaoSemParcelas()) {
              <p class="mt-1 text-xs text-perigo" role="status">
                Este produto legado está sem a quantidade de parcelas. Preencha antes de salvar.
              </p>
            }
            @if (erroQuantidadeParcelas(); as mensagem) {
              <p id="erro-p-parcelas" class="erro-campo" role="alert">{{ mensagem }}</p>
            }
          </div>
          <div class="flex items-end gap-2">
            <button class="btn-primario w-full" [disabled]="formProduto.invalid">{{ editando() ? 'Salvar' : 'Adicionar' }}</button>
            @if (editando()) { <button type="button" class="btn-fantasma" (click)="cancelarEdicao()">Cancelar</button> }
          </div>
        </form>

        <div class="tabela-responsiva-wrap mt-5">
          <table class="tabela-responsiva w-full text-left text-sm">
            <thead class="text-suave"><tr><th scope="col" class="py-2 font-medium">Produto</th><th scope="col" class="font-medium">Tipo</th><th scope="col" class="font-medium">Preço</th><th scope="col" class="font-medium">Parcelas</th><th scope="col" class="sr-only">Ações</th></tr></thead>
            <tbody class="divide-y divide-borda">
              @for (p of produtosFiltrados(); track p.id) {
                <tr [class.opacity-60]="!p.ativo">
                  <td data-label="Produto" class="py-3 font-medium">{{ p.nome }}</td>
                  <td data-label="Tipo">{{ p.tipoProdutoNome }}</td>
                  <td data-label="Preço">{{ moeda(p.precoBase) }}</td>
                  <td data-label="Parcelas">
                    @if (p.quantidadeParcelas === null) {
                      <span class="text-perigo">Não informada</span>
                    } @else {
                      {{ p.quantidadeParcelas }}
                    }
                  </td>
                  <td data-label="Ações" class="whitespace-nowrap text-right">
                    <button type="button" class="btn-fantasma min-h-9 px-2 text-sm" (click)="editar(p)">Editar</button>
                    <button type="button" class="btn-fantasma min-h-9 px-2 text-sm" (click)="alternarProduto(p)">
                      {{ p.ativo ? 'Inativar' : 'Reativar' }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="py-6 text-center text-suave">Nenhum produto {{ nomeFiltro() ? 'neste tipo' : 'cadastrado' }}.</td></tr>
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

  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly formProduto = new FormGroup({
    tipoProdutoId: this.fb.control('', Validators.required),
    nome: this.fb.control('', [Validators.required, Validators.maxLength(150)]),
    precoBase: this.fb.control(0, [Validators.required, Validators.min(0.01)]),
    quantidadeParcelas: new FormControl<number | null>(null, [
      Validators.required, Validators.min(1), inteiroPositivo,
    ]),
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
    this.erro.set(null);
    this.formProduto.setValue({
      tipoProdutoId: p.tipoProdutoId,
      nome: p.nome,
      precoBase: p.precoBase,
      quantidadeParcelas: p.quantidadeParcelas,
    });
  }

  protected cancelarEdicao(): void {
    this.editando.set(null);
    this.formProduto.reset({
      tipoProdutoId: this.filtroTipo() ?? '',
      nome: '',
      precoBase: 0,
      quantidadeParcelas: null,
    });
  }

  protected produtoEmEdicaoSemParcelas(): boolean {
    const produto = this.produtos().find((p) => p.id === this.editando());
    return produto?.quantidadeParcelas === null && this.formProduto.controls.quantidadeParcelas.value === null;
  }

  protected atualizarAvisoParcelasLegado(): void {
    const control = this.formProduto.controls.quantidadeParcelas;
    if (control.valid && this.erro()?.includes('ainda não informa a quantidade de parcelas')) {
      this.erro.set(null);
    }
  }

  protected erroQuantidadeParcelas(): string | null {
    const control = this.formProduto.controls.quantidadeParcelas;
    if (!control.touched && !control.dirty) return null;
    if (control.hasError('required')) return 'Informe a quantidade de parcelas.';
    if (control.hasError('min')) return 'A quantidade deve ser pelo menos 1.';
    if (control.hasError('inteiroPositivo')) return 'Use um número inteiro igual ou maior que 1, sem casas decimais.';
    return null;
  }

  protected salvarProduto(): void {
    if (this.formProduto.invalid) {
      this.formProduto.markAllAsTouched();
      return;
    }
    const v = this.formProduto.getRawValue();
    const quantidadeParcelas = v.quantidadeParcelas;
    if (typeof quantidadeParcelas !== 'number' || !Number.isInteger(quantidadeParcelas) || quantidadeParcelas < 1) {
      this.formProduto.controls.quantidadeParcelas.markAsTouched();
      return;
    }
    const id = this.editando();
    const atual = this.produtos().find((p) => p.id === id);
    const entrada: ProdutoEntrada = { ...v, quantidadeParcelas };
    const req = id
      ? this.api.atualizarProduto(id, { ...entrada, ativo: atual?.ativo ?? true })
      : this.api.criarProduto(entrada);
    // Em caso de erro, o formulário mantém o que foi digitado.
    req.subscribe({ next: () => { this.erro.set(null); this.cancelarEdicao(); this.carregar(); }, error: (e) => this.erro.set(mensagemDeErro(e)) });
  }

  protected alternarProduto(p: Produto): void {
    if (p.quantidadeParcelas === null) {
      this.editar(p);
      this.erro.set(`O produto "${p.nome}" ainda não informa a quantidade de parcelas. Preencha esse campo e salve antes de ${p.ativo ? 'inativar' : 'reativar'} o produto.`);
      return;
    }
    const atualizacao: ProdutoAtualizacao = {
      tipoProdutoId: p.tipoProdutoId,
      nome: p.nome,
      precoBase: p.precoBase,
      quantidadeParcelas: p.quantidadeParcelas,
      ativo: !p.ativo,
    };
    this.api.atualizarProduto(p.id, atualizacao)
      .subscribe({
        next: () => { this.erro.set(null); this.carregar(); },
        error: (e) => this.erro.set(mensagemDeErro(e)),
      });
  }
}
