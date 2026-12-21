import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { Problema, RespostaConversa } from '../../core/modelos';
import { formatarMoeda, formatarTelefone } from '../../shared/formato';

interface Bolha {
  autor: 'eu' | 'ia';
  texto: string;
  resposta?: RespostaConversa;
}

const COOLDOWN_MS = 2500;

@Component({
  selector: 'app-ia-chat',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="mx-auto flex h-[calc(100dvh-10.5rem)] min-h-64 max-w-3xl flex-col md:h-[calc(100dvh-4rem)]">
      <div>
        <h1 class="text-3xl font-extrabold">Assistente com IA</h1>
        <p class="mt-1 text-suave">Tire dúvidas sobre clientes, peça sugestões e crie ações futuras.</p>
        <div class="mt-3 flex gap-2" role="tablist" aria-label="Modo do assistente">
          <button type="button" role="tab" [attr.aria-selected]="modo() === 'assistente'" class="btn-secundario" (click)="modo.set('assistente')">Assistente</button>
          <button type="button" role="tab" [attr.aria-selected]="modo() === 'cadastro'" class="btn-secundario" (click)="modo.set('cadastro')">Cadastrar venda</button>
        </div>
      </div>

      <div #rolagem class="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl border border-borda bg-superficie-2 p-3 sm:p-4" role="log" aria-live="polite" aria-label="Conversa com a IA">
        @for (b of bolhas(); track $index) {
          @if (b.autor === 'eu') {
            <p class="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-sm bg-marca px-4 py-2 text-sobre-marca animate-surgir">{{ b.texto }}</p>
          } @else if (b.resposta?.status === 'AguardandoConfirmacao') {
            @if (b.resposta; as resp) {
            <div class="max-w-[90%] rounded-2xl rounded-bl-sm border border-marca/50 bg-superficie p-4 shadow-calor animate-surgir">
              <p class="font-semibold">Confira os dados antes de salvar</p>
              @if (resp.rascunho; as r) {
                <dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <div><dt class="text-suave">Cliente</dt><dd class="font-medium">{{ r.nomeOuRazaoSocial }} ({{ r.tipoPessoa }})</dd></div>
                  @if (r.documento) { <div><dt class="text-suave">CPF/CNPJ</dt><dd class="font-medium">{{ r.documento }}</dd></div> }
                  @if (r.telefone) { <div><dt class="text-suave">Telefone</dt><dd class="font-medium">{{ tel(r.telefone) }}</dd></div> }
                  @if (r.email) { <div><dt class="text-suave">E-mail</dt><dd class="font-medium break-all">{{ r.email }}</dd></div> }
                  @if (r.endereco) { <div class="sm:col-span-2"><dt class="text-suave">Endereço</dt><dd class="font-medium">{{ r.endereco }}</dd></div> }
                  <div><dt class="text-suave">Produto</dt><dd class="font-medium">{{ r.tipoProdutoNome }} › {{ r.produtoNome }}</dd></div>
                  <div><dt class="text-suave">Quantidade × unitário</dt><dd class="font-medium">{{ r.quantidade }} × {{ moeda(r.valorUnitario ?? r.precoCatalogo) }} = <strong>{{ moeda((r.valorUnitario ?? r.precoCatalogo ?? 0) * (r.quantidade ?? 0)) }}</strong></dd></div>
                </dl>
              }
              @if (resp.sessaoId === sessaoId() && status() === 'AguardandoConfirmacao') {
                <div class="mt-4 flex flex-wrap gap-2">
                  <button type="button" class="btn-primario" (click)="acao('confirmar')" [disabled]="ocupado()">Confirmar</button>
                  <button type="button" class="btn-secundario" (click)="acao('editar')" [disabled]="ocupado()">Editar</button>
                  <button type="button" class="btn-perigo" (click)="acao('cancelar')" [disabled]="ocupado()">Cancelar</button>
                </div>
              }
            </div>
            }
          } @else {
            <div class="w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-bl-sm bg-superficie px-4 py-2 animate-surgir">
              {{ b.texto }}
              @if (b.resposta?.clienteId) {
                <a class="mt-1 block text-sm" routerLink="/app/clientes">Ver na lista de clientes →</a>
              }
            </div>
          }
        } @empty {
          <div class="grid h-full place-items-center text-center text-suave">
            <div>
              <svg aria-hidden="true" class="mx-auto h-8 w-8 text-suave" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-9.5A7.5 7.5 0 0 1 10.5 4h2A7.5 7.5 0 0 1 20 11.5Z"/><path d="M8 11h8M8 14h5"/></svg>
              <p class="mt-2">Mande a primeira venda. Pode ser em várias mensagens — eu vou juntando.</p>
            </div>
          </div>
        }
        @if (ocupado()) { <p class="w-fit rounded-2xl bg-superficie px-4 py-2 text-suave"><span class="animate-pulse">Interpretando…</span></p> }
      </div>

      <form class="mt-3 flex shrink-0 items-end gap-2" (ngSubmit)="enviar()">
        <label for="msg" class="sr-only">Mensagem</label>
        <textarea id="msg" name="msg" rows="2" maxlength="2000" class="campo flex-1 resize-none" [(ngModel)]="rascunho"
          [placeholder]="modo() === 'assistente' ? 'Pergunte ou peça um agendamento…' : 'Digite os dados do cliente e da venda…'" (keydown.enter)="enterEnviar($event)"
          aria-describedby="dica-envio"></textarea>
        <button class="btn-primario" [disabled]="!rascunho.trim() || ocupado() || esperaMs() > 0">
          {{ esperaMs() > 0 ? 'Aguarde…' : 'Enviar' }}
        </button>
      </form>
      <p id="dica-envio" class="mt-1 text-xs text-suave">Enter envia · Shift+Enter adiciona uma linha. Nada é salvo sem confirmar.</p>
      @if (aviso()) { <p class="mt-2 text-sm text-perigo" role="status">{{ aviso() }}</p> }
    </div>
  `,
})
export class IaChatComponent {
  private readonly api = inject(ApiService);
  private readonly rolagem = viewChild<ElementRef<HTMLElement>>('rolagem');

  protected readonly moeda = formatarMoeda;
  protected readonly tel = formatarTelefone;
  protected readonly bolhas = signal<Bolha[]>([]);
  protected readonly sessaoId = signal<string | null>(null);
  protected readonly status = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly esperaMs = signal(0);
  protected readonly aviso = signal<string | null>(null);
  protected readonly modo = signal<'assistente' | 'cadastro'>('assistente');
  protected rascunho = '';
  private retomadaPodeSerAplicada = true;

  constructor() {
    // Retoma uma conversa em andamento (ex.: o vendedor recarregou a página).
    this.api.sessaoAtiva().subscribe((s) => {
      if (s && this.retomadaPodeSerAplicada) {
        this.retomadaPodeSerAplicada = false;
        this.sessaoId.set(s.sessaoId);
        this.status.set(s.status);
        this.adicionar({ autor: 'ia', texto: s.mensagem, resposta: s });
      }
    });
  }

  protected enterEnviar(ev: Event): void {
    const k = ev as KeyboardEvent;
    if (!k.shiftKey) {
      k.preventDefault();
      this.enviar();
    }
  }

  protected enviar(): void {
    const texto = this.rascunho.trim();
    if (!texto || this.ocupado() || this.esperaMs() > 0) return;
    if (this.modo() === 'assistente') {
      this.aviso.set(null);
      this.ocupado.set(true);
      this.adicionar({ autor: 'eu', texto });
      this.api.enviarMensagemAssistente(texto).subscribe({
        next: (r) => {
          this.rascunho = '';
          this.adicionar({ autor: 'ia', texto: r.mensagem });
          this.ocupado.set(false);
        },
        error: (e) => { this.aviso.set(mensagemDeErro(e)); this.ocupado.set(false); },
      });
      return;
    }
    this.retomadaPodeSerAplicada = false;
    this.aviso.set(null);
    this.ocupado.set(true);
    this.adicionar({ autor: 'eu', texto });
    this.iniciarEspera(COOLDOWN_MS); // espelha o cooldown do servidor para não gerar 429 à toa

    this.api.enviarMensagemIa(texto, this.sessaoId()).subscribe({
      next: (r) => {
        this.rascunho = '';
        this.aplicar(r);
      },
      error: (e: unknown) => {
        // Mantém o texto no campo para reenviar.
        if (e instanceof HttpErrorResponse && e.status === 429) {
          this.iniciarEspera((e.error as Problema)?.esperarMs ?? COOLDOWN_MS);
          this.bolhas.update((l) => l.slice(0, -1));
        }
        this.aviso.set(mensagemDeErro(e));
        this.ocupado.set(false);
      },
    });
  }

  protected acao(a: 'confirmar' | 'editar' | 'cancelar'): void {
    const id = this.sessaoId();
    if (!id) return;
    this.retomadaPodeSerAplicada = false;
    this.ocupado.set(true);
    this.adicionar({ autor: 'eu', texto: { confirmar: 'Confirmar', editar: 'Editar', cancelar: 'Cancelar' }[a] });
    this.api.acaoSessao(id, a).subscribe({
      next: (r) => this.aplicar(r),
      error: (e) => { this.aviso.set(mensagemDeErro(e)); this.ocupado.set(false); },
    });
  }

  private aplicar(r: RespostaConversa): void {
    const encerrada = r.status === 'Concluido' || r.status === 'Cancelado';
    this.sessaoId.set(encerrada ? null : r.sessaoId);
    this.status.set(encerrada ? null : r.status);
    this.adicionar({ autor: 'ia', texto: r.mensagem, resposta: r });
    this.ocupado.set(false);
  }

  private adicionar(b: Bolha): void {
    this.bolhas.update((l) => [...l, b]);
    queueMicrotask(() => {
      const el = this.rolagem()?.nativeElement;
      const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el?.scrollTo({ top: el.scrollHeight, behavior: movimentoReduzido ? 'auto' : 'smooth' });
    });
  }

  private iniciarEspera(ms: number): void {
    this.esperaMs.set(ms);
    setTimeout(() => this.esperaMs.set(0), ms);
  }
}
