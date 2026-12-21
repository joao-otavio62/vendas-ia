// Contratos espelhando os DTOs da API (.NET). Enums trafegam como string.

export type TipoPessoa = 'PF' | 'PJ';
export type StatusAssinatura = 'PendentePagamento' | 'Ativo' | 'Inadimplente';
export type StatusFluxo =
  | 'Coletando'
  | 'AguardandoConfirmacao'
  | 'Concluido'
  | 'Cancelado';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  role: 'Admin' | 'Vendedor';
  telefoneWhatsApp: string | null;
  statusAssinatura: StatusAssinatura;
  plano: string | null;
}

export interface Sessao {
  accessToken: string;
  expiraEm: string;
  usuario: Usuario;
}

export interface Plano {
  codigo: string;
  nome: string;
  precoMensal: number;
  descricao: string;
  recursos: string[];
  destaque: boolean;
}

export interface TipoProduto {
  id: string;
  nome: string;
  ativo: boolean;
  quantidadeProdutos: number;
}

export interface Produto {
  id: string;
  tipoProdutoId: string;
  tipoProdutoNome: string;
  nome: string;
  precoBase: number;
  quantidadeParcelas: number | null;
  ativo: boolean;
}

export interface ProdutoEntrada {
  tipoProdutoId: string;
  nome: string;
  precoBase: number;
  quantidadeParcelas: number;
}

export interface ProdutoAtualizacao extends ProdutoEntrada {
  ativo: boolean;
}

export interface ClienteResumo {
  id: string;
  nomeOuRazaoSocial: string;
  tipoPessoa: TipoPessoa;
  documentoMascarado: string | null;
  telefone: string | null;
  criadoEm: string;
  categoriasCompradas: string[];
}

export interface ClienteEntrada {
  tipoPessoa: TipoPessoa;
  nomeOuRazaoSocial: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  observacoes: string | null;
}

export interface ClienteDetalhe extends ClienteEntrada {
  id: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Pagina<T> {
  itens: T[];
  paginaAtual: number;
  tamanhoPagina: number;
  totalItens: number;
  totalPaginas: number;
}

export interface ResumoFinanceiro {
  totalSemana: number;
  totalMes: number;
  totalAno: number;
  quantidadeCompras: number;
  ultimaCompraEm: string | null;
}

export interface Compra {
  vendaId: string;
  dataVenda: string;
  produto: string;
  tipoProduto: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
}

export interface Rascunho {
  tipoPessoa: string | null;
  nomeOuRazaoSocial: string | null;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  observacoes: string | null;
  tipoProdutoNome: string | null;
  produtoNome: string | null;
  quantidade: number | null;
  valorUnitario: number | null;
  precoCatalogo: number | null;
}

export interface RespostaConversa {
  sessaoId: string;
  status: StatusFluxo;
  camposFaltantes: string[];
  rascunho: Rascunho;
  mensagem: string;
  clienteId: string | null;
  vendaId: string | null;
}

export interface RespostaAssistente {
  mensagem: string;
  agendamentoId: string | null;
}

/** RFC 7807 devolvido pela API. */
export interface Problema {
  status?: number;
  title?: string;
  detail?: string;
  errors?: Record<string, string[]>;
  esperarMs?: number;
}
