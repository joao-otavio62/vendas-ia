import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { ClienteResumo, Produto, TipoProduto } from '../../core/modelos';
import { formatarDocumento, formatarMoeda } from '../../shared/formato';

/**
 * Registro manual de venda. Regra de dependência (RF03): o campo Produto fica bloqueado até um
 * Tipo de Produto ser escolhido e então carrega SOMENTE os produtos daquele tipo, vindos da API.
 */
@Component({
  selector: 'app-venda-manual',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <h1 class="text-3xl font-extrabold">Venda manual</h1>
    <p class="mt-1 text-suave">Prefere digitar? Registre a venda de um cliente já cadastrado. Para cadastrar tudo de uma vez, use o <a routerLink="/app/ia">cadastro com IA</a>.</p>

    <form class="cartao mt-6 max-w-2xl space-y-5" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
      <div class="relative">
        <label for="busca-cliente" class="rotulo">Cliente</label>
        @if (clienteSelecionado(); as c) {
          <div class="flex items-center justify-between rounded-xl border border-marca bg-sol/10 px-3 py-2">
            <span><strong>{{ c.nomeOuRazaoSocial }}</strong> <span class="text-sm text-suave">{{ c.documentoMascarado ?? '' }}</span></span>
            <button type="button" class="btn-fantasma min-h-9 px-2 text-sm" (click)="limparCliente()">Trocar</button>
          </div>
        } @else {
          <input id="busca-cliente" class="campo" placeholder="Busque por nome, CPF/CNPJ ou telefone" autocomplete="off"
            [formControl]="busca" role="combobox" aria-autocomplete="list" aria-controls="lista-clientes"
            [attr.aria-expanded]="sugestoes().length > 0" [attr.aria-activedescendant]="sugestoes().length ? 'cliente-opcao-' + indiceSugestao() : null"
            (keydown)="teclaSugestoes($event)" />
          @if (sugestoes().length) {
            <ul id="lista-clientes" role="listbox" class="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-borda bg-superficie shadow-lg">
              @for (c of sugestoes(); track c.id; let i = $index) {
                <li [id]="'cliente-opcao-' + i" role="option" [attr.aria-selected]="indiceSugestao() === i"
                  tabindex="-1" class="min-h-11 cursor-pointer px-3 py-2 hover:bg-superficie-2"
                  [class.bg-superficie-2]="indiceSugestao() === i" (click)="escolher(c)">
                  {{ c.nomeOuRazaoSocial }} <span class="text-sm text-suave">{{ c.documentoMascarado ?? '' }}</span>
                </li>
              }
            </ul>
          }
        }
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label for="tipo" class="rotulo">Tipo de produto</label>
          <select id="tipo" class="campo" formControlName="tipoProdutoId">
            <option value="" disabled>Selecione o tipo…</option>
            @for (t of tipos(); track t.id) { <option [value]="t.id">{{ t.nome }}</option> }
          </select>
        </div>
        <div>
          <label for="produto" class="rotulo">Produto</label>
          <select id="produto" class="campo" formControlName="produtoId" aria-describedby="dica-produto">
            <option value="" disabled>{{ form.controls.tipoProdutoId.value ? (carregandoProdutos() ? 'Carregando…' : 'Selecione o produto…') : 'Escolha o tipo primeiro' }}</option>
            @for (p of produtos(); track p.id) {
              <option [value]="p.id">{{ p.nome }} — {{ moeda(p.precoBase) }} — {{ descricaoParcelas(p) }}</option>
            }
          </select>
          @if (!form.controls.tipoProdutoId.value) { <p id="dica-produto" class="mt-1 text-xs text-suave">Liberado após escolher o tipo.</p> }
        </div>
        <div>
          <label for="qtd" class="rotulo">Quantidade</label>
          <input id="qtd" type="number" min="1" step="1" class="campo" formControlName="quantidade" />
        </div>
        <div>
          <label for="valor" class="rotulo">Valor unitário (opcional)</label>
          <input id="valor" type="number" min="0.01" step="0.01" class="campo" formControlName="valorUnitario" placeholder="Usa o preço do catálogo" />
          <p class="mt-1 text-xs text-suave">Vazio usa o preço-base do catálogo; preenchido usa o valor informado.</p>
        </div>
      </div>

      @if (estimativaTotal() !== null) {
        <p class="rounded-lg bg-superficie-2 p-3 text-sm" aria-live="polite">
          Total estimado: <strong class="tabular-nums">{{ moeda(estimativaTotal()!) }}</strong>
          <span class="text-suave">· calculado pelo {{ form.controls.valorUnitario.value !== null ? 'valor unitário informado' : 'preço-base do catálogo' }} × quantidade; não inclui regras adicionais.</span>
        </p>
      }

      @if (erro()) { <p class="erro-campo" role="alert">{{ erro() }}</p> }
      @if (sucesso()) { <p class="rounded-xl border border-sucesso/40 bg-sucesso/10 p-3 text-sm" role="status">{{ sucesso() }}</p> }
      <button class="btn-primario" [disabled]="form.invalid || !clienteSelecionado() || enviando()">Registrar venda</button>
    </form>
  `,
})
export class VendaManualComponent {
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly moeda = formatarMoeda;
  protected readonly doc = formatarDocumento;
  protected descricaoParcelas(produto: Produto): string {
    if (produto.quantidadeParcelas === null) return 'parcelas não informadas';
    return `${produto.quantidadeParcelas} ${produto.quantidadeParcelas === 1 ? 'parcela' : 'parcelas'}`;
  }

  protected readonly tipos = signal<TipoProduto[]>([]);
  protected readonly produtos = signal<Produto[]>([]);
  protected readonly carregandoProdutos = signal(false);
  protected readonly sugestoes = signal<ClienteResumo[]>([]);
  protected readonly indiceSugestao = signal(0);
  protected readonly clienteSelecionado = signal<
    Pick<ClienteResumo, 'id' | 'nomeOuRazaoSocial' | 'documentoMascarado'> | null
  >(null);
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly sucesso = signal<string | null>(null);
  protected readonly estimativaTotal = signal<number | null>(null);

  protected readonly busca = this.fb.control('');
  protected readonly form = this.fb.group({
    tipoProdutoId: ['', Validators.required],
    produtoId: [{ value: '', disabled: true }, Validators.required],
    quantidade: [1, [Validators.required, Validators.min(1)]],
    valorUnitario: this.fb.control<number | null>(null, Validators.min(0.01)),
  });

  constructor() {
    this.api.tipos().subscribe((t) => this.tipos.set(t));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.recalcularEstimativa());

    const clienteId = inject(ActivatedRoute).snapshot.queryParamMap.get('cliente');
    if (clienteId) {
      this.api.cliente(clienteId).subscribe((c) =>
        this.clienteSelecionado.set({
          id: c.id,
          nomeOuRazaoSocial: c.nomeOuRazaoSocial,
          documentoMascarado: null,
        }),
      );
    }

    // Tipo → Produto: bloqueia, limpa e recarrega a cada troca de tipo.
    this.form.controls.tipoProdutoId.valueChanges
      .pipe(
        distinctUntilChanged(),
        switchMap((tipoId) => {
          const produto = this.form.controls.produtoId;
          produto.reset('');
          produto.disable();
          this.produtos.set([]);
          if (!tipoId) return of<Produto[]>([]);
          this.carregandoProdutos.set(true);
          return this.api.produtos(tipoId);
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (lista) => {
          this.produtos.set(lista);
          this.carregandoProdutos.set(false);
          if (lista.length) this.form.controls.produtoId.enable();
          this.recalcularEstimativa();
        },
        error: (e) => {
          this.carregandoProdutos.set(false);
          this.erro.set(mensagemDeErro(e));
        },
      });

    this.busca.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((t) => (t.trim().length < 2 ? of(null) : this.api.clientes({ busca: t, pagina: 1, tamanhoPagina: 8 }))),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (p) => { this.sugestoes.set(p?.itens ?? []); this.indiceSugestao.set(0); },
        error: () => this.sugestoes.set([]),
      });
  }

  protected escolher(c: ClienteResumo): void {
    this.clienteSelecionado.set(c);
    this.sugestoes.set([]);
    this.indiceSugestao.set(0);
  }

  protected limparCliente(): void {
    this.clienteSelecionado.set(null);
    this.busca.setValue('');
    this.indiceSugestao.set(0);
  }

  protected teclaSugestoes(event: KeyboardEvent): void {
    const lista = this.sugestoes();
    if (event.key === 'Escape' && lista.length) {
      event.preventDefault();
      this.sugestoes.set([]);
      return;
    }
    if (event.key === 'ArrowDown' && lista.length) {
      event.preventDefault();
      this.indiceSugestao.update((i) => (i + 1) % lista.length);
      return;
    }
    if (event.key === 'ArrowUp' && lista.length) {
      event.preventDefault();
      this.indiceSugestao.update((i) => (i - 1 + lista.length) % lista.length);
      return;
    }
    if (event.key === 'Enter' && lista.length) {
      event.preventDefault();
      this.escolher(lista[this.indiceSugestao()]);
    }
  }

  protected salvar(): void {
    const cliente = this.clienteSelecionado();
    if (this.form.invalid || !cliente) return;
    const v = this.form.getRawValue();
    this.enviando.set(true);
    this.erro.set(null);
    this.sucesso.set(null);
    this.api.registrarVenda({ clienteId: cliente.id, tipoProdutoId: v.tipoProdutoId, produtoId: v.produtoId, quantidade: v.quantidade, valorUnitario: v.valorUnitario || null })
      .subscribe({
        next: () => {
          this.sucesso.set(`Venda registrada para ${cliente.nomeOuRazaoSocial}.`);
          this.form.patchValue({ quantidade: 1, valorUnitario: null });
          this.enviando.set(false);
        },
        error: (e) => {
          this.erro.set(mensagemDeErro(e));
          this.enviando.set(false);
        },
      });
  }

  private recalcularEstimativa(): void {
    const produto = this.produtos().find((p) => p.id === this.form.controls.produtoId.value);
    if (!produto) {
      this.estimativaTotal.set(null);
      return;
    }
    const unitario = this.form.controls.valorUnitario.value ?? produto.precoBase;
    this.estimativaTotal.set(unitario * this.form.controls.quantidade.value);
  }
}
