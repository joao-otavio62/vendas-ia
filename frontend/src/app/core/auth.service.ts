import { HttpClient } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, tap } from 'rxjs';
import { Sessao, Usuario } from './modelos';

const TEMPO_LIMITE_INATIVIDADE_MS = 15 * 60 * 1000;
const EVENTOS_DE_ATIVIDADE = ['click', 'keydown', 'mousemove', 'pointerdown', 'scroll', 'touchstart', 'wheel'];
const CHAVE_SESSAO_DA_ABA = 'vendasia_sessao_da_aba';

/**
 * Sessão do usuário. O access token fica SÓ em memória (nunca em localStorage — XSS não o
 * encontra persistido). O refresh token é um cookie httpOnly que o JavaScript não lê; ao
 * recarregar a mesma aba, `restaurar()` troca o cookie por um novo access token. Uma aba nova
 * exige login, mesmo se o navegador restaurar cookies de sessão anteriores.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  private readonly token = signal<string | null>(null);
  readonly usuario = signal<Usuario | null>(null);
  readonly autenticado = computed(() => this.usuario() !== null);
  readonly ehAdmin = computed(() => this.usuario()?.role === 'Admin');

  private renovacaoEmAndamento: Observable<string | null> | null = null;
  private restauracaoInicialPermitida = true;
  private versaoSessao = 0;
  private ultimaAtividadeEm = 0;
  private ultimoMarcadorPersistidoEm = 0;
  private temporizadorInatividade: ReturnType<typeof setTimeout> | null = null;
  private monitoramentoIniciado = false;

  private readonly registrarAtividade: EventListener = () => {
    if (!this.autenticado() || this.document.visibilityState === 'hidden') return;
    const agora = Date.now();
    this.ultimaAtividadeEm = agora;
    if (agora - this.ultimoMarcadorPersistidoEm >= 1000) this.persistirMarcadorSessao(agora);
    this.agendarExpiracao();
  };

  private readonly verificarAoRetornar: EventListener = () => {
    if (this.document.visibilityState !== 'hidden') this.verificarExpiracao();
  };

  get accessToken(): string | null {
    return this.token();
  }

  login(email: string, senha: string): Observable<Usuario> {
    this.restauracaoInicialPermitida = false;
    const versaoDaRequisicao = ++this.versaoSessao;
    return this.http.post<Sessao>('/api/v1/auth/login', { email, senha }, { withCredentials: true }).pipe(
      tap((s) => {
        if (versaoDaRequisicao === this.versaoSessao) this.aplicar(s, true);
      }),
      map((s) => s.usuario),
    );
  }

  /** Renova o access token pelo cookie. Chamadas concorrentes compartilham a mesma requisição. */
  renovar(): Observable<string | null> {
    if (!this.autenticado() && !this.restauracaoInicialPermitida) return of(null);
    this.restauracaoInicialPermitida = false;

    if (!this.renovacaoEmAndamento) {
      const versaoDaRequisicao = this.versaoSessao;
      this.renovacaoEmAndamento = this.http
        .post<Sessao>('/api/v1/auth/refresh', {}, { withCredentials: true })
        .pipe(
          tap((s) => {
            if (versaoDaRequisicao === this.versaoSessao) {
              this.aplicar(s);
            }
          }),
          map((s) => (versaoDaRequisicao === this.versaoSessao ? s.accessToken : null)),
          catchError(() => {
            if (versaoDaRequisicao === this.versaoSessao) this.limpar();
            return of(null);
          }),
          finalize(() => (this.renovacaoEmAndamento = null)),
          shareReplay(1),
        );
    }
    return this.renovacaoEmAndamento;
  }

  /** Usado na inicialização do app (APP_INITIALIZER). Nunca falha. */
  restaurar(): Promise<unknown> {
    const storage = this.document.defaultView?.sessionStorage;
    const marcador = Number(storage?.getItem(CHAVE_SESSAO_DA_ABA));
    const agora = Date.now();
    if (!storage || !Number.isFinite(marcador) || marcador > agora
      || agora - marcador >= TEMPO_LIMITE_INATIVIDADE_MS) {
      this.restauracaoInicialPermitida = false;
      storage?.removeItem(CHAVE_SESSAO_DA_ABA);
      return Promise.resolve(null);
    }
    this.ultimaAtividadeEm = marcador;
    this.ultimoMarcadorPersistidoEm = marcador;
    return firstValueFrom(this.renovar());
  }

  atualizarUsuario(u: Usuario): void {
    this.usuario.set(u);
  }

  logout(): void {
    this.http.post('/api/v1/auth/logout', {}, { withCredentials: true }).subscribe({ error: () => undefined });
    this.limpar();
    void this.router.navigateByUrl('/login');
  }

  limpar(): void {
    this.restauracaoInicialPermitida = false;
    this.versaoSessao++;
    this.pararMonitoramento();
    this.document.defaultView?.sessionStorage.removeItem(CHAVE_SESSAO_DA_ABA);
    this.ultimoMarcadorPersistidoEm = 0;
    this.token.set(null);
    this.usuario.set(null);
  }

  private aplicar(s: Sessao, iniciarNovaSessao = false): void {
    this.token.set(s.accessToken);
    this.usuario.set(s.usuario);
    if (iniciarNovaSessao || !this.monitoramentoIniciado) {
      if (iniciarNovaSessao) {
        this.ultimaAtividadeEm = Date.now();
        this.persistirMarcadorSessao(this.ultimaAtividadeEm);
      }
      this.iniciarMonitoramento();
    }
  }

  private persistirMarcadorSessao(agora: number): void {
    this.document.defaultView?.sessionStorage.setItem(CHAVE_SESSAO_DA_ABA, String(agora));
    this.ultimoMarcadorPersistidoEm = agora;
  }

  private iniciarMonitoramento(): void {
    this.pararMonitoramento();
    this.monitoramentoIniciado = true;
    for (const evento of EVENTOS_DE_ATIVIDADE) {
      this.document.addEventListener(evento, this.registrarAtividade, true);
    }
    this.document.addEventListener('visibilitychange', this.verificarAoRetornar);
    this.agendarExpiracao();
  }

  private pararMonitoramento(): void {
    if (this.temporizadorInatividade !== null) {
      clearTimeout(this.temporizadorInatividade);
      this.temporizadorInatividade = null;
    }
    if (!this.monitoramentoIniciado) return;
    for (const evento of EVENTOS_DE_ATIVIDADE) {
      this.document.removeEventListener(evento, this.registrarAtividade, true);
    }
    this.document.removeEventListener('visibilitychange', this.verificarAoRetornar);
    this.monitoramentoIniciado = false;
  }

  private agendarExpiracao(): void {
    if (this.temporizadorInatividade !== null) clearTimeout(this.temporizadorInatividade);
    const inativoPor = Date.now() - this.ultimaAtividadeEm;
    const restante = Math.max(0, TEMPO_LIMITE_INATIVIDADE_MS - inativoPor);
    this.temporizadorInatividade = setTimeout(() => this.verificarExpiracao(), restante);
  }

  private verificarExpiracao(): void {
    this.temporizadorInatividade = null;
    if (!this.autenticado()) return;
    const inativoPor = Date.now() - this.ultimaAtividadeEm;
    if (inativoPor >= TEMPO_LIMITE_INATIVIDADE_MS) {
      this.logout();
      return;
    }
    this.agendarExpiracao();
  }
}
