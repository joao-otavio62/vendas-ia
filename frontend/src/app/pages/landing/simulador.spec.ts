import { simularExtracao } from './simulador';

describe('simularExtracao', () => {
  it('extrai um cadastro completo de uma mensagem típica de WhatsApp', () => {
    const r = simularExtracao('Vendi 3 unidades de camiseta pra Maria Souza, CPF 529.982.247-25, tel (11) 98888-7777');
    const valor = (rotulo: string) => r.campos.find((c) => c.rotulo === rotulo)?.valor;

    expect(valor('Nome')).toBe('Maria Souza');
    expect(valor('Tipo de pessoa')).toBe('PF');
    expect(valor('Quantidade')).toBe('3');
    expect(valor('Produto')).toBe('Camiseta');
    expect(r.faltantes).toEqual([]);
  });

  it('aponta exatamente o que falta', () => {
    const r = simularExtracao('cliente Ana pediu um colar');
    expect(r.faltantes).toEqual(['Tipo de pessoa (PF/PJ)', 'Telefone ou CPF/CNPJ', 'Quantidade']);
  });

  it('classifica CNPJ como pessoa jurídica', () => {
    const r = simularExtracao('Loja Bela LTDA, CNPJ 11.222.333/0001-81');
    expect(r.campos.find((c) => c.rotulo === 'Tipo de pessoa')?.valor).toBe('PJ');
    expect(r.campos.find((c) => c.rotulo === 'CNPJ')?.valor).toBe('11.222.333/0001-81');
  });
});
