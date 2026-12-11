/**
 * Demonstração da landing page — roda 100% no navegador, sem chamar a API nem a IA.
 * Imita o que o motor real faz: extrai campos de texto livre e aponta o que falta.
 */
export interface CampoSimulado {
  rotulo: string;
  valor: string | null;
}

export interface ResultadoSimulado {
  campos: CampoSimulado[];
  faltantes: string[];
}

const PRODUTOS_DEMO = ['camiseta', 'tênis', 'colar', 'brinco', 'fone bluetooth', 'carregador', 'vestido'];

export function simularExtracao(texto: string): ResultadoSimulado {
  const t = texto.trim();
  const baixo = t.toLowerCase();

  const cnpj = t.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/)?.[0] ?? null;
  const cpf = cnpj ? null : (t.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/)?.[0] ?? null);
  const telefone = t.match(/\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/)?.[0] ?? null;
  const email = t.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? null;
  const qtd = t.match(/\b(\d{1,4})\s*(?:x\b|un\b|unid|unidades?|pe[cç]as?)/i)?.[1] ?? null;
  const produto = PRODUTOS_DEMO.find((p) => baixo.includes(p)) ?? null;

  // Nome: "pra Maria Souza", "cliente João", "nome: Ana Lima" — até a próxima vírgula/ponto.
  const nome =
    t.match(/(?:cliente|nome|pra|para)\s*:?\s+([A-ZÀ-Ú][\wÀ-ú]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ú][\wÀ-ú]+)*)/)?.[1] ?? null;
  const tipoPessoa = cnpj || /\bltda\b|\bme\b|\beireli\b/i.test(t) ? 'PJ' : cpf ? 'PF' : null;

  const campos: CampoSimulado[] = [
    { rotulo: 'Nome', valor: nome },
    { rotulo: 'Tipo de pessoa', valor: tipoPessoa },
    { rotulo: tipoPessoa === 'PJ' ? 'CNPJ' : 'CPF', valor: cnpj ?? cpf },
    { rotulo: 'Telefone', valor: telefone },
    { rotulo: 'E-mail', valor: email },
    { rotulo: 'Produto', valor: produto ? produto[0].toUpperCase() + produto.slice(1) : null },
    { rotulo: 'Quantidade', valor: qtd },
  ];

  const faltantes: string[] = [];
  if (!nome) faltantes.push('Nome do cliente');
  if (!tipoPessoa) faltantes.push('Tipo de pessoa (PF/PJ)');
  if (!telefone && !cpf && !cnpj) faltantes.push('Telefone ou CPF/CNPJ');
  if (!produto) faltantes.push('Produto do catálogo');
  if (!qtd) faltantes.push('Quantidade');

  return { campos, faltantes };
}
