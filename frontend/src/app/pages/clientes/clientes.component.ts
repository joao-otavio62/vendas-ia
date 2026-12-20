import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime } from 'rxjs';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import {
  ClienteEntrada,
  ClienteResumo,
  Pagina,
  TipoProduto,
} from '../../core/modelos';
import { formatarData, formatarTelefone } from '../../shared/formato';
import { FormClienteComponent } from './form-cliente.component';
import { PerfilClienteComponent } from './perfil-cliente.component';
interface Aba {
  id: string;
  nome: string;
}

/**
 * Listagem + sub-abas de perfil. Clicar num cliente abre uma aba nova ao lado da "Lista" —
 * a lista (busca, filtro, página) continua viva em memória, então voltar não perde o contexto.
 */
@Component({
  selector: 'app-clientes',
  imports: [FormsModule, FormClienteComponent, PerfilClienteComponent],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-3xl font-extrabold">Clientes</h1>
        <p class="mt-1 text-suave">
          Sua carteira, com o histórico de compras de cada um.
        </p>
      </div>
      <button
        type="button"
        class="btn-primario"
        (click)="novo.set(!novo()); abaAtiva.set('lista')"
      >
        + Novo cliente
      </button>
    </div>

    <div
      role="tablist"
      aria-label="Clientes abertos"
      class="mt-6 flex gap-1 overflow-x-auto border-b border-borda"
      (keydown)="teclaAbas($event)"
    >
      <button
        role="tab"
        id="aba-lista"
        type="button"
        [attr.aria-selected]="abaAtiva() === 'lista'"
        aria-controls="painel-lista"
        [attr.tabindex]="abaAtiva() === 'lista' ? 0 : -1"
        (click)="abaAtiva.set('lista')"
        class="aba"
        [class.aba-ativa]="abaAtiva() === 'lista'"
      >
        Lista
      </button>
      @for (a of abas(); track a.id) {
        <div class="flex shrink-0 items-center">
          <button
            role="tab"
            type="button"
            [id]="'aba-' + a.id"
            [attr.aria-selected]="abaAtiva() === a.id"
            [attr.aria-controls]="'painel-' + a.id"
            [attr.tabindex]="abaAtiva() === a.id ? 0 : -1"
            (click)="abaAtiva.set(a.id)"
            class="aba max-w-48 truncate"
            [class.aba-ativa]="abaAtiva() === a.id"
          >
            {{ a.nome }}
          </button>
          <button
            type="button"
            class="-ml-1 grid h-8 w-8 place-items-center rounded-lg text-suave hover:bg-superficie-2"
            (click)="fechar(a.id)"
            [attr.aria-label]="'Fechar aba de ' + a.nome"
          >
            ×
          </button>
        </div>
      }
    </div>

    <!-- Painel: lista (escondido, não destruído, quando outra aba está ativa) -->
    <section
      id="painel-lista"
      role="tabpanel"
      aria-labelledby="aba-lista"
      [hidden]="abaAtiva() !== 'lista'"
      class="pt-5"
    >
      @if (novo()) {
        <div class="cartao mb-6">
          <h2 class="mb-4 text-lg font-bold">Novo cliente</h2>
          <app-form-cliente
            #formNovo
            rotuloSalvar="Cadastrar"
            (salvar)="criar($event)"
            (cancelar)="novo.set(false)"
          />
        </div>
      }

      <div class="grid gap-3 sm:grid-cols-[1fr_220px]">
        <div>
          <label for="busca" class="sr-only">Buscar clientes</label>
          <input
            id="busca"
            type="search"
            class="campo"
            placeholder="Buscar por nome, CPF/CNPJ ou telefone"
            [ngModel]="busca()"
            (ngModelChange)="buscar($event)"
          />
        </div>
        <div>
          <label for="filtro-tipo" class="sr-only"
            >Filtrar por tipo de produto comprado</label
          >
          <select
            id="filtro-tipo"
            class="campo"
            [ngModel]="filtroTipo()"
            (ngModelChange)="filtroTipo.set($event); irPara(1)"
          >
            <option [ngValue]="null">Todos os tipos de produto</option>
            @for (t of tipos(); track t.id) {
              <option [ngValue]="t.id">Comprou: {{ t.nome }}</option>
            }
          </select>
        </div>
      </div>

      @if (erro()) {
        <p class="mt-4 erro-campo" role="alert">{{ erro() }}</p>
      }

      <div class="cartao tabela-responsiva-wrap mt-4 p-0">
        <table class="tabela-responsiva w-full text-left text-sm">
          <caption class="sr-only">
            Lista de clientes
          </caption>
          <thead class="border-b border-borda text-suave">
            <tr>
              <th scope="col" class="px-4 py-3 font-medium">Nome</th>
              <th scope="col" class="font-medium">Categoria</th>
              <th scope="col" class="font-medium">Tipo</th>
              <th scope="col" class="font-medium">Documento</th>
              <th scope="col" class="font-medium">Telefone</th>
              <th scope="col" class="font-medium">Desde</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-borda" [attr.aria-busy]="carregando()">
            @for (c of pagina()?.itens ?? []; track c.id) {
              <tr class="hover:bg-superficie-2/60">
                <td data-label="Nome" class="px-4 py-3">
                  <button
                    type="button"
                    class="font-semibold text-marca-forte hover:underline"
                    (click)="abrir(c)"
                  >
                    {{ c.nomeOuRazaoSocial }}
                  </button>
                </td>
                <td data-label="Categoria">
                  @if (c.categoriasCompradas.length > 0) {
                    <span class="categoria">{{
                      c.categoriasCompradas.join(', ')
                    }}</span>
                  } @else {
                    <span class="categoria">Sem compras</span>
                  }
                </td>

                <td data-label="Tipo">
                  <span class="selo">{{ c.tipoPessoa }}</span>
                </td>
                <td data-label="Documento" class="font-mono text-xs">
                  {{ c.documentoMascarado ?? '—' }}
                </td>
                <td data-label="Telefone">{{ tel(c.telefone) }}</td>
                <td data-label="Desde" class="text-suave">
                  {{ data(c.criadoEm) }}
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="px-4 py-10 text-center text-suave">
                  {{
                    carregando() ? 'Carregando…' : 'Nenhum cliente encontrado.'
                  }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (pagina(); as p) {
        <nav
          class="mt-4 flex items-center justify-between text-sm"
          aria-label="Paginação"
        >
          <span class="text-suave"
            >{{ p.totalItens }} cliente(s) · página {{ p.paginaAtual }} de
            {{ p.totalPaginas || 1 }}</span
          >
          <div class="flex gap-2">
            <button
              type="button"
              class="btn-secundario min-h-10 px-3"
              [disabled]="p.paginaAtual <= 1"
              (click)="irPara(p.paginaAtual - 1)"
            >
              Anterior
            </button>
            <button
              type="button"
              class="btn-secundario min-h-10 px-3"
              [disabled]="p.paginaAtual >= p.totalPaginas"
              (click)="irPara(p.paginaAtual + 1)"
            >
              Próxima
            </button>
          </div>
        </nav>
      }
    </section>

    @for (a of abas(); track a.id) {
      <section
        [id]="'painel-' + a.id"
        role="tabpanel"
        [attr.aria-labelledby]="'aba-' + a.id"
        [hidden]="abaAtiva() !== a.id"
        class="pt-5"
      >
        <app-perfil-cliente
          [clienteId]="a.id"
          (renomeado)="renomear(a.id, $event)"
        />
      </section>
    }
  `,
  styles: [
    `
      .aba {
        @apply min-h-11 rounded-t-lg border-b-2 border-transparent px-4 text-sm font-medium text-suave hover:text-texto;
      }
      .aba-ativa {
        @apply border-marca text-marca-forte font-semibold;
        background: rgb(var(--marca) / 0.08);
      }
    `,
  ],
})
export class ClientesComponent {
  private readonly api = inject(ApiService);
  private readonly buscaDigitada = new Subject<string>();
  private readonly formNovo = viewChild<FormClienteComponent>('formNovo');

  protected readonly tel = formatarTelefone;
  protected readonly data = formatarData;
  protected readonly busca = signal('');
  protected readonly filtroTipo = signal<string | null>(null);
  protected readonly pagina = signal<Pagina<ClienteResumo> | null>(null);
  protected readonly tipos = signal<TipoProduto[]>([]);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly novo = signal(false);
  protected readonly abas = signal<Aba[]>([]);
  protected readonly abaAtiva = signal<string>('lista');
  private readonly ordemAbas = computed(() => [
    'lista',
    ...this.abas().map((a) => a.id),
  ]);
  private requisicaoLista = 0;

  constructor() {
    this.api.tipos(true).subscribe((t) => this.tipos.set(t));
    this.buscaDigitada
      .pipe(debounceTime(300), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.irPara(1));
    this.irPara(1);
  }

  protected buscar(v: string): void {
    this.busca.set(v);
    this.buscaDigitada.next(v);
  }

  protected irPara(n: number): void {
    const requisicao = ++this.requisicaoLista;
    this.carregando.set(true);
    this.api
      .clientes({
        busca: this.busca(),
        tipoProdutoId: this.filtroTipo(),
        pagina: n,
        tamanhoPagina: 20,
      })
      .subscribe({
        next: (p) => {
          if (requisicao !== this.requisicaoLista) return;
          this.pagina.set(p);
          this.erro.set(null);
          this.carregando.set(false);
        },
        error: (e) => {
          if (requisicao !== this.requisicaoLista) return;
          this.erro.set(mensagemDeErro(e));
          this.carregando.set(false);
        },
      });
  }

  protected abrir(c: { id: string; nomeOuRazaoSocial: string }): void {
    if (!this.abas().some((a) => a.id === c.id)) {
      this.abas.update((l) =>
        [...l, { id: c.id, nome: c.nomeOuRazaoSocial }].slice(-8),
      ); // no máximo 8 abas
    }
    this.abaAtiva.set(c.id);
  }

  protected fechar(id: string): void {
    this.abas.update((l) => l.filter((a) => a.id !== id));
    if (this.abaAtiva() === id) this.abaAtiva.set('lista');
  }

  protected renomear(id: string, nome: string): void {
    this.abas.update((l) => l.map((a) => (a.id === id ? { ...a, nome } : a)));
    this.irPara(this.pagina()?.paginaAtual ?? 1);
  }

  protected criar(c: ClienteEntrada): void {
    this.api.criarCliente(c).subscribe({
      next: (criado) => {
        this.formNovo()?.concluir();
        this.novo.set(false);
        this.busca.set(criado.nomeOuRazaoSocial);
        this.filtroTipo.set(null);
        this.abaAtiva.set('lista');
        this.irPara(1);
      },
      error: (e) => this.formNovo()?.concluir(e),
    });
  }

  /** Setas esquerda/direita navegam entre abas (padrão WAI-ARIA de tabs). */
  protected teclaAbas(ev: KeyboardEvent): void {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const ordem = this.ordemAbas();
    const i = ordem.indexOf(this.abaAtiva());
    const prox =
      ordem[
        (i + (ev.key === 'ArrowRight' ? 1 : -1) + ordem.length) % ordem.length
      ];
    this.abaAtiva.set(prox);
    queueMicrotask(() => document.getElementById('aba-' + prox)?.focus());
  }
}
