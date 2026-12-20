import { Component, ElementRef, OnDestroy, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { forkJoin } from 'rxjs';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { ClienteDetalhe, ClienteEntrada, Compra, ResumoFinanceiro } from '../../core/modelos';
import { formatarData, formatarDocumento, formatarMoeda, formatarTelefone } from '../../shared/formato';
import { FormClienteComponent } from './form-cliente.component';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

/** Soma das compras por mês nos últimos 6 meses (fuso de São Paulo). Puro — testável. */
export function totaisPorMes(compras: Compra[], agora = new Date()): { rotulo: string; total: number }[] {
  const fmtChave = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo' });
  const fmtRotulo = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'America/Sao_Paulo' });
  const meses: { chave: string; rotulo: string; total: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(agora.getFullYear(), agora.getMonth() - i, 15);
    meses.push({ chave: fmtChave.format(d), rotulo: fmtRotulo.format(d).replace('.', ''), total: 0 });
  }
  for (const c of compras) {
    const m = meses.find((x) => x.chave === fmtChave.format(new Date(c.dataVenda)));
    if (m) m.total += c.valorTotal;
  }
  return meses.map(({ rotulo, total }) => ({ rotulo, total: Math.round(total * 100) / 100 }));
}

@Component({
  selector: 'app-perfil-cliente',
  imports: [FormClienteComponent, RouterLink],
  template: `
    @if (erro()) { <p class="erro-campo" role="alert">{{ erro() }}</p> }
    @if (cliente(); as c) {
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-2xl font-extrabold">{{ c.nomeOuRazaoSocial }}</h2>
          <p class="text-sm text-suave">{{ c.tipoPessoa === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física' }} · cliente desde {{ data(c.criadoEm) }}</p>
        </div>
        <div class="flex gap-2">
          <a class="btn-secundario" routerLink="/app/vendas/nova" [queryParams]="{ cliente: c.id }">+ Venda</a>
          <button type="button" class="btn-secundario" (click)="editando.set(!editando())">{{ editando() ? 'Fechar edição' : 'Editar ficha' }}</button>
        </div>
      </div>

      <!-- Cards de resumo financeiro -->
      <div class="mt-5 grid gap-4 sm:grid-cols-3">
        @for (k of cards(); track k.rotulo) {
          <div class="cartao relative overflow-hidden">
            <p class="text-sm font-medium text-suave">{{ k.rotulo }}</p>
            <p class="mt-1 font-display text-3xl font-extrabold">{{ moeda(k.valor) }}</p>
          </div>
        }
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section class="cartao" [attr.aria-labelledby]=\"'ficha-' + c.id\">
          <h3 [id]=\"'ficha-' + c.id\" class="text-lg font-bold">Ficha cadastral</h3>
          @if (editando()) {
            <div class="mt-4">
              <app-form-cliente #form [inicial]="c" (salvar)="salvar($event)" (cancelar)="editando.set(false)" />
            </div>
          } @else {
            <dl class="mt-4 grid gap-3 text-sm">
              <div><dt class="text-suave">{{ c.tipoPessoa === 'PJ' ? 'CNPJ' : 'CPF' }}</dt><dd class="font-medium">{{ doc(c.documento) }}</dd></div>
              <div><dt class="text-suave">Telefone</dt><dd class="font-medium">{{ tel(c.telefone) }}</dd></div>
              <div><dt class="text-suave">E-mail</dt><dd class="font-medium break-all">{{ c.email || '—' }}</dd></div>
              <div><dt class="text-suave">Endereço</dt><dd class="font-medium">{{ c.endereco || '—' }}</dd></div>
              <div><dt class="text-suave">Observações</dt><dd class="font-medium whitespace-pre-line">{{ c.observacoes || '—' }}</dd></div>
            </dl>
          }
        </section>

        <section class="cartao" [attr.aria-labelledby]=\"'grafico-' + c.id\">
          <h3 [id]=\"'grafico-' + c.id\" class="text-lg font-bold">Compras nos últimos 6 meses</h3>
          <div class="relative mt-4 h-56"><canvas #grafico role="img" [attr.aria-label]="descricaoGrafico()"></canvas></div>
          <p class="mt-2 text-sm text-suave">{{ descricaoGrafico() }}</p>
        </section>
      </div>

      <section class="cartao tabela-responsiva-wrap mt-6" [attr.aria-labelledby]=\"'hist-' + c.id\">
        <h3 [id]=\"'hist-' + c.id\" class="text-lg font-bold">Histórico de compras <span class="selo">{{ resumo()?.quantidadeCompras ?? 0 }}</span></h3>
        <table class="tabela-responsiva mt-3 w-full text-left text-sm">
          <thead class="text-suave"><tr><th scope="col" class="py-2 font-medium">Data</th><th scope="col" class="font-medium">Produto</th><th scope="col" class="font-medium">Categoria</th><th scope="col" class="text-right font-medium">Qtd</th><th scope="col" class="text-right font-medium">Unitário</th><th scope="col" class="text-right font-medium">Total</th></tr></thead>
          <tbody class="divide-y divide-borda">
            @for (v of compras(); track v.vendaId) {
              <tr>
                <td data-label="Data" class="py-2.5 whitespace-nowrap">{{ data(v.dataVenda) }}</td>
                <td data-label="Produto" class="font-medium">{{ v.produto }}</td>
                <td data-label="Categoria"><span class="selo">{{ v.tipoProduto }}</span></td>
                <td data-label="Quantidade" class="text-right">{{ v.quantidade }}</td>
                <td data-label="Unitário" class="text-right">{{ moeda(v.valorUnitario) }}</td>
                <td data-label="Total" class="text-right font-semibold">{{ moeda(v.valorTotal) }}</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="py-6 text-center text-suave">Nenhuma compra registrada ainda.</td></tr>
            }
          </tbody>
        </table>
      </section>
    } @else if (!erro()) {
      <p class="text-suave">Carregando cliente…</p>
    }
  `,
})
export class PerfilClienteComponent implements OnDestroy {
  private readonly api = inject(ApiService);
  readonly clienteId = input.required<string>();
  readonly renomeado = output<string>();

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('grafico');
  private readonly form = viewChild<FormClienteComponent>('form');
  private grafico: Chart | null = null;

  protected readonly moeda = formatarMoeda;
  protected readonly data = formatarData;
  protected readonly doc = formatarDocumento;
  protected readonly tel = formatarTelefone;

  protected readonly cliente = signal<ClienteDetalhe | null>(null);
  protected readonly resumo = signal<ResumoFinanceiro | null>(null);
  protected readonly compras = signal<Compra[]>([]);
  protected readonly editando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly cards = computed(() => [
    { rotulo: 'Últimos 7 dias', valor: this.resumo()?.totalSemana ?? 0 },
    { rotulo: 'Mês vigente', valor: this.resumo()?.totalMes ?? 0 },
    { rotulo: 'Ano vigente', valor: this.resumo()?.totalAno ?? 0 },
  ]);
  private readonly serie = computed(() => totaisPorMes(this.compras()));
  protected readonly descricaoGrafico = computed(
    () => 'Total comprado por mês: ' + this.serie().map((m) => `${m.rotulo} ${formatarMoeda(m.total)}`).join(', '));

  constructor() {
    effect(() => this.carregar(this.clienteId()));
    effect(() => this.desenhar(this.canvas()?.nativeElement, this.serie()));
  }

  ngOnDestroy(): void {
    this.grafico?.destroy();
  }

  protected salvar(entrada: ClienteEntrada): void {
    const id = this.clienteId();
    this.api.atualizarCliente(id, entrada).subscribe({
      next: (c) => {
        this.form()?.concluir();
        this.cliente.set(c);
        this.editando.set(false);
        this.renomeado.emit(c.nomeOuRazaoSocial);
      },
      error: (e) => this.form()?.concluir(e),
    });
  }

  private carregar(id: string): void {
    forkJoin({ c: this.api.cliente(id), r: this.api.resumo(id), h: this.api.compras(id) }).subscribe({
      next: ({ c, r, h }) => {
        this.cliente.set(c);
        this.resumo.set(r);
        this.compras.set(h);
      },
      error: (e) => this.erro.set(mensagemDeErro(e)),
    });
  }

  private desenhar(el: HTMLCanvasElement | undefined, serie: { rotulo: string; total: number }[]): void {
    if (!el) return;
    const cor = (v: string) => `rgb(${getComputedStyle(document.documentElement).getPropertyValue(v).trim().replaceAll(' ', ',')})`;
    this.grafico?.destroy();
    this.grafico = new Chart(el, {
      type: 'bar',
      data: {
        labels: serie.map((s) => s.rotulo),
        datasets: [{ data: serie.map((s) => s.total), backgroundColor: cor('--marca'), borderRadius: 8, maxBarThickness: 42 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : undefined,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => formatarMoeda(c.parsed.y) } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: cor('--texto-suave') } },
          y: { beginAtZero: true, grid: { color: cor('--borda') }, ticks: { color: cor('--texto-suave'), callback: (v) => formatarMoeda(Number(v)) } },
        },
      },
    });
  }
}
