import { formatarDocumento, formatarMoeda, formatarTelefone } from './formato';
import { totaisPorMes } from '../pages/clientes/perfil-cliente.component';

describe('formatação', () => {
  it('formata moeda em reais', () => expect(formatarMoeda(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50'));
  it('formata telefone E.164 brasileiro', () => expect(formatarTelefone('5511999998888')).toBe('(11) 99999-8888'));
  it('formata CPF e CNPJ', () => {
    expect(formatarDocumento('52998224725')).toBe('529.982.247-25');
    expect(formatarDocumento('11222333000181')).toBe('11.222.333/0001-81');
  });
});

describe('totaisPorMes', () => {
  it('agrupa no mês de São Paulo e ignora compras antigas', () => {
    const agora = new Date('2026-06-20T12:00:00Z');
    const serie = totaisPorMes(
      [
        // 01/06 01:00 UTC = 31/05 22:00 em SP → conta em maio
        { vendaId: '1', dataVenda: '2026-06-01T01:00:00Z', produto: 'A', tipoProduto: 'T', quantidade: 1, valorUnitario: 10, valorTotal: 10 },
        { vendaId: '2', dataVenda: '2026-06-10T12:00:00Z', produto: 'A', tipoProduto: 'T', quantidade: 2, valorUnitario: 10, valorTotal: 20 },
        { vendaId: '3', dataVenda: '2025-01-10T12:00:00Z', produto: 'A', tipoProduto: 'T', quantidade: 1, valorUnitario: 99, valorTotal: 99 },
      ],
      agora,
    );
    expect(serie.length).toBe(6);
    expect(serie[5].total).toBe(20);
    expect(serie[4].total).toBe(10);
    expect(serie.reduce((s, m) => s + m.total, 0)).toBe(30);
  });
});
