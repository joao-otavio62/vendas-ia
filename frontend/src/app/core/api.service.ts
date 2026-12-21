import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ClienteDetalhe, ClienteEntrada, ClienteResumo, Compra, Pagina, Plano, Problema, Produto,
  ProdutoAtualizacao, ProdutoEntrada, RespostaAssistente, RespostaConversa, ResumoFinanceiro, TipoProduto, Usuario,
} from './modelos';

/** Cliente tipado da API. Um método por endpoint; nenhuma regra de negócio aqui. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1';

  planos(): Observable<Plano[]> {
    return this.http.get<Plano[]>(`${this.base}/publico/planos`);
  }

  preCadastro(dados: { nome: string; email: string; senha: string; telefoneWhatsApp: string | null; plano: string }) {
    return this.http.post<{ vendedorId: string; checkoutUrl: string }>(`${this.base}/auth/pre-cadastro`, dados);
  }

  // Catálogo
  tipos(incluirInativos = false) {
    return this.http.get<TipoProduto[]>(`${this.base}/tipos-produto`, { params: { incluirInativos } });
  }
  criarTipo(nome: string) {
    return this.http.post<TipoProduto>(`${this.base}/tipos-produto`, { nome, ativo: true });
  }
  atualizarTipo(id: string, nome: string, ativo: boolean) {
    return this.http.put<TipoProduto>(`${this.base}/tipos-produto/${id}`, { nome, ativo });
  }
  produtos(tipoProdutoId?: string | null, incluirInativos = false) {
    let params = new HttpParams().set('incluirInativos', incluirInativos);
    if (tipoProdutoId) params = params.set('tipoProdutoId', tipoProdutoId);
    return this.http.get<Produto[]>(`${this.base}/produtos`, { params });
  }
  criarProduto(p: ProdutoEntrada) {
    return this.http.post<Produto>(`${this.base}/produtos`, { ...p, ativo: true });
  }
  atualizarProduto(id: string, p: ProdutoAtualizacao) {
    return this.http.put<Produto>(`${this.base}/produtos/${id}`, p);
  }

  // Clientes
  clientes(f: { busca?: string; tipoProdutoId?: string | null; pagina: number; tamanhoPagina: number }) {
    let params = new HttpParams().set('pagina', f.pagina).set('tamanhoPagina', f.tamanhoPagina);
    if (f.busca?.trim()) params = params.set('busca', f.busca.trim());
    if (f.tipoProdutoId) params = params.set('tipoProdutoId', f.tipoProdutoId);
    return this.http.get<Pagina<ClienteResumo>>(`${this.base}/clientes`, { params });
  }
  cliente(id: string) {
    return this.http.get<ClienteDetalhe>(`${this.base}/clientes/${id}`);
  }
  criarCliente(c: ClienteEntrada) {
    return this.http.post<ClienteDetalhe>(`${this.base}/clientes`, c);
  }
  atualizarCliente(id: string, c: ClienteEntrada) {
    return this.http.put<ClienteDetalhe>(`${this.base}/clientes/${id}`, c);
  }
  resumo(id: string) {
    return this.http.get<ResumoFinanceiro>(`${this.base}/clientes/${id}/resumo-financeiro`);
  }
  compras(id: string) {
    return this.http.get<Compra[]>(`${this.base}/clientes/${id}/compras`);
  }
  registrarVenda(v: { clienteId: string; tipoProdutoId: string; produtoId: string; quantidade: number; valorUnitario: number | null }) {
    return this.http.post(`${this.base}/vendas`, v);
  }

  // IA
  sessaoAtiva() {
    return this.http.get<RespostaConversa | null>(`${this.base}/ia/sessao-ativa`);
  }
  enviarMensagemIa(texto: string, sessaoId: string | null) {
    return this.http.post<RespostaConversa>(`${this.base}/ia/mensagens`, { texto, sessaoId });
  }
  acaoSessao(id: string, acao: 'confirmar' | 'editar' | 'cancelar') {
    return this.http.post<RespostaConversa>(`${this.base}/ia/sessoes/${id}/${acao}`, {});
  }
  enviarMensagemAssistente(texto: string) {
    return this.http.post<RespostaAssistente>(`${this.base}/ia/assistente`, { texto });
  }

  // Conta / Admin
  atualizarWhatsApp(telefoneWhatsApp: string | null) {
    return this.http.put<Usuario>(`${this.base}/conta/whatsapp`, { telefoneWhatsApp });
  }
  contasTeste() {
    return this.http.get<Usuario[]>(`${this.base}/admin/contas-teste`);
  }
  criarContaTeste(d: { nome: string; email: string; senha: string; telefoneWhatsApp: string | null }) {
    return this.http.post<Usuario>(`${this.base}/admin/contas-teste`, d);
  }
}

/** Extrai uma mensagem legível de um erro HTTP (ProblemDetails), sem vazar detalhes técnicos. */
export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof HttpErrorResponse) {
    if (erro.status === 0) return 'Sem conexão com o servidor. Verifique sua internet.';
    const p = erro.error as Problema | null;
    if (p?.errors) return Object.values(p.errors).flat().join(' ');
    if (p?.title) return [p.title, p.detail].filter(Boolean).join(' ');
  }
  return 'Algo deu errado. Tente novamente.';
}

/** Erros de validação por campo (chaves em minúsculas para casar com os formulários). */
export function errosPorCampo(erro: unknown): Record<string, string> {
  if (!(erro instanceof HttpErrorResponse)) return {};
  const p = erro.error as Problema | null;
  return Object.fromEntries(Object.entries(p?.errors ?? {}).map(([k, v]) => [k.toLowerCase(), v.join(' ')]));
}
