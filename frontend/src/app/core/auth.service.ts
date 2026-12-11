import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, tap } from 'rxjs';
import { Sessao, Usuario } from './modelos';

/**
 * Sessão do usuário. O access token fica SÓ em memória (nunca em localStorage — XSS não o
 * encontra persistido). O refresh token é um cookie httpOnly que o JavaScript não lê; ao
 * recarregar a página, `restaurar()` troca o cookie por um novo access token.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly token = signal<string | null>(null);
  readonly usuario = signal<Usuario | null>(null);
  readonly autenticado = computed(() => this.usuario() !== null);
  readonly ehAdmin = computed(() => this.usuario()?.role === 'Admin');

  private renovacaoEmAndamento: Observable<string | null> | null = null;

  get accessToken(): string | null {
    return this.token();
  }

  login(email: string, senha: string): Observable<Usuario> {
    return this.http.post<Sessao>('/api/v1/auth/login', { email, senha }, { withCredentials: true }).pipe(
      tap((s) => this.aplicar(s)),
      map((s) => s.usuario),
    );
  }

  /** Renova o access token pelo cookie. Chamadas concorrentes compartilham a mesma requisição. */
  renovar(): Observable<string | null> {
    this.renovacaoEmAndamento ??= this.http
      .post<Sessao>('/api/v1/auth/refresh', {}, { withCredentials: true })
      .pipe(
        tap((s) => this.aplicar(s)),
        map((s) => s.accessToken),
        catchError(() => {
          this.limpar();
          return of(null);
        }),
        finalize(() => (this.renovacaoEmAndamento = null)),
        shareReplay(1),
      );
    return this.renovacaoEmAndamento;
  }

  /** Usado na inicialização do app (APP_INITIALIZER). Nunca falha. */
  restaurar(): Promise<unknown> {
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
    this.token.set(null);
    this.usuario.set(null);
  }

  private aplicar(s: Sessao): void {
    this.token.set(s.accessToken);
    this.usuario.set(s.usuario);
  }
}
