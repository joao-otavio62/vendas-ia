using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Api.Features.Clientes;

public sealed class ServicoClientes(
    AppDbContext db,
    ICifradorCampos cifrador,
    IValidator<ClienteEntrada> validador,
    TimeProvider relogio,
    IOptions<FusoOpcoes> fuso)
{
    public const int TamanhoMaximoPagina = 100;

    public async Task<Pagina<ClienteResumo>> ListarAsync(string? busca, Guid? tipoProdutoId, int pagina, int tamanho, CancellationToken ct)
    {
        pagina = Math.Max(1, pagina);
        tamanho = Math.Clamp(tamanho, 1, TamanhoMaximoPagina);

        // O Global Query Filter já restringe ao vendedor do token.
        var q = db.Clientes.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(busca))
        {
            var termo = busca.Trim();
            var digitos = DocumentoUtil.SomenteDigitos(termo);
            if (digitos.Length >= 10 && termo.All(c => char.IsAsciiDigit(c) || " .-/()+".Contains(c)))
            {
                // Documento e telefone são cifrados: busca exata pelo blind index.
                var hashDoc = cifrador.IndiceCego(digitos);
                var tel = TelefoneUtil.Normalizar(digitos);
                var hashTel = tel is null ? null : cifrador.IndiceCego(tel);
                q = q.Where(c => c.DocumentoHash == hashDoc || (hashTel != null && c.TelefoneHash == hashTel));
            }
            else
            {
                var padrao = $"%{TextoUtil.EscaparLike(termo)}%";
                q = q.Where(c => EF.Functions.ILike(c.NomeOuRazaoSocial, padrao, "\\"));
            }
        }

        if (tipoProdutoId is { } tipoId)
        {
            q = q.Where(c => c.Vendas.Any(v => v.Produto!.TipoProdutoId == tipoId));
        }

        var total = await q.CountAsync(ct);
        var itens = await q
            .OrderBy(c => c.NomeOuRazaoSocial).ThenBy(c => c.Id)
            .Skip((pagina - 1) * tamanho).Take(tamanho)
            .ToListAsync(ct);

        // Consulta agregada somente para a página atual: uma linha distinta por cliente/categoria,
        // sem carregar vendas fora da página ou disparar uma consulta por cliente.
        var categoriasPorCliente = new Dictionary<Guid, List<string>>();
        if (itens.Count > 0)
        {
            var ids = itens.Select(c => c.Id).ToArray();
            var categorias = await db.Vendas.AsNoTracking()
                .Where(v => ids.Contains(v.ClienteId))
                .Select(v => new { v.ClienteId, Nome = v.Produto!.TipoProduto!.Nome })
                .Distinct()
                .OrderBy(x => x.ClienteId).ThenBy(x => x.Nome)
                .ToListAsync(ct);

            categoriasPorCliente = categorias
                .GroupBy(x => x.ClienteId)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Nome).ToList());
        }

        return new Pagina<ClienteResumo>(
            itens.Select(c => new ClienteResumo(
                c.Id,
                c.NomeOuRazaoSocial,
                c.TipoPessoa,
                DocumentoUtil.Mascarar(c.Documento),
                c.Telefone,
                c.CriadoEm,
                categoriasPorCliente.TryGetValue(c.Id, out var nomes) ? nomes : []))
                .ToList(),
            pagina, tamanho, total);
    }

    public async Task<ClienteDetalhe> ObterAsync(Guid id, CancellationToken ct)
    {
        // Cliente de outro vendedor é invisível pelo filtro → 404 (não 403: não confirmamos que existe).
        var c = await db.Clientes.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NaoEncontrado("Cliente");
        return ParaDetalhe(c);
    }

    public async Task<ClienteDetalhe> CriarAsync(ClienteEntrada entrada, CancellationToken ct)
    {
        var cliente = await MontarNovoAsync(entrada, ct);
        db.Clientes.Add(cliente);
        await db.SaveChangesAsync(ct);
        return ParaDetalhe(cliente);
    }

    public async Task<ClienteDetalhe> AtualizarAsync(Guid id, ClienteEntrada entrada, CancellationToken ct)
    {
        await validador.ValidarOuFalharAsync(entrada, ct);
        var c = await db.Clientes.SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NaoEncontrado("Cliente");
        await GarantirDocumentoUnicoAsync(entrada, id, ct);
        Aplicar(c, entrada);
        await db.SaveChangesAsync(ct);
        return ParaDetalhe(c);
    }

    /// <summary>
    /// Procura um cliente existente do vendedor pelo documento (prioritário) ou telefone, para que
    /// uma nova venda via IA não duplique o cadastro.
    /// </summary>
    public async Task<Cliente?> LocalizarExistenteAsync(ClienteEntrada entrada, CancellationToken ct)
    {
        var doc = DocumentoUtil.SomenteDigitos(entrada.Documento);
        if (doc.Length > 0)
        {
            var hash = cifrador.IndiceCego(doc);
            var porDoc = await db.Clientes.SingleOrDefaultAsync(c => c.DocumentoHash == hash, ct);
            if (porDoc is not null)
            {
                return porDoc;
            }

            // Documento informado e não encontrado: é um cliente novo, mesmo que o telefone coincida.
            return null;
        }

        var tel = TelefoneUtil.Normalizar(entrada.Telefone);
        if (tel is null)
        {
            return null;
        }

        var hashTel = cifrador.IndiceCego(tel);
        return await db.Clientes.Where(c => c.TelefoneHash == hashTel).OrderBy(c => c.CriadoEm).FirstOrDefaultAsync(ct);
    }

    /// <summary>Valida e monta (sem salvar) um novo cliente — usado também pela confirmação da IA dentro da mesma transação.</summary>
    public async Task<Cliente> MontarNovoAsync(ClienteEntrada entrada, CancellationToken ct)
    {
        await validador.ValidarOuFalharAsync(entrada, ct);
        await GarantirDocumentoUnicoAsync(entrada, null, ct);
        var c = new Cliente { NomeOuRazaoSocial = entrada.NomeOuRazaoSocial.Trim() };
        Aplicar(c, entrada);
        return c;
    }

    public async Task<ResumoFinanceiro> ResumoAsync(Guid clienteId, CancellationToken ct)
    {
        await GarantirExisteAsync(clienteId, ct);
        var p = PeriodosFinanceiros.Calcular(relogio.GetUtcNow(), TimeZoneInfo.FindSystemTimeZoneById(fuso.Value.FusoHorario));
        // Três SUMs simples: tradução SQL garantida e cada uma usa o índice (VendedorId, ClienteId, DataVenda).
        var vendas = db.Vendas.AsNoTracking().Where(v => v.ClienteId == clienteId && v.DataVenda <= p.Fim);
        var semana = await vendas.Where(v => v.DataVenda >= p.InicioSemana).SumAsync(v => (decimal?)v.ValorTotal, ct) ?? 0m;
        var mes = await vendas.Where(v => v.DataVenda >= p.InicioMes).SumAsync(v => (decimal?)v.ValorTotal, ct) ?? 0m;
        var ano = await vendas.Where(v => v.DataVenda >= p.InicioAno).SumAsync(v => (decimal?)v.ValorTotal, ct) ?? 0m;
        var quantidade = await db.Vendas.CountAsync(v => v.ClienteId == clienteId, ct);
        var ultima = await db.Vendas.Where(v => v.ClienteId == clienteId).MaxAsync(v => (DateTimeOffset?)v.DataVenda, ct);

        return new ResumoFinanceiro(semana, mes, ano, quantidade, ultima);
    }

    public async Task<IReadOnlyList<CompraHistorico>> HistoricoAsync(Guid clienteId, CancellationToken ct)
    {
        await GarantirExisteAsync(clienteId, ct);
        return await db.Vendas.AsNoTracking()
            .Where(v => v.ClienteId == clienteId)
            .OrderByDescending(v => v.DataVenda)
            .Take(500)
            .Select(v => new CompraHistorico(v.Id, v.DataVenda, v.Produto!.Nome, v.Produto.TipoProduto!.Nome, v.Quantidade, v.ValorUnitarioCongelado, v.ValorTotal))
            .ToListAsync(ct);
    }

    private async Task GarantirExisteAsync(Guid clienteId, CancellationToken ct)
    {
        if (!await db.Clientes.AnyAsync(c => c.Id == clienteId, ct))
        {
            throw new NaoEncontrado("Cliente");
        }
    }

    private async Task GarantirDocumentoUnicoAsync(ClienteEntrada entrada, Guid? ignorarId, CancellationToken ct)
    {
        var doc = DocumentoUtil.SomenteDigitos(entrada.Documento);
        if (doc.Length == 0)
        {
            return;
        }

        var hash = cifrador.IndiceCego(doc);
        if (await db.Clientes.AnyAsync(c => c.DocumentoHash == hash && c.Id != ignorarId, ct))
        {
            throw new Conflito("Já existe um cliente com este CPF/CNPJ.");
        }
    }

    private void Aplicar(Cliente c, ClienteEntrada e)
    {
        var doc = DocumentoUtil.SomenteDigitos(e.Documento);
        var tel = TelefoneUtil.Normalizar(e.Telefone);

        c.TipoPessoa = e.TipoPessoa;
        c.NomeOuRazaoSocial = e.NomeOuRazaoSocial.Trim();
        c.Documento = doc.Length > 0 ? doc : null;
        c.DocumentoHash = doc.Length > 0 ? cifrador.IndiceCego(doc) : null;
        c.Telefone = tel;
        c.TelefoneHash = tel is null ? null : cifrador.IndiceCego(tel);
        c.Email = string.IsNullOrWhiteSpace(e.Email) ? null : e.Email.Trim().ToLowerInvariant();
        c.Endereco = string.IsNullOrWhiteSpace(e.Endereco) ? null : e.Endereco.Trim();
        c.Observacoes = string.IsNullOrWhiteSpace(e.Observacoes) ? null : e.Observacoes.Trim();
    }

    private static ClienteDetalhe ParaDetalhe(Cliente c) =>
        new(c.Id, c.TipoPessoa, c.NomeOuRazaoSocial, c.Documento, c.Telefone, c.Email, c.Endereco, c.Observacoes, c.CriadoEm, c.AtualizadoEm);
}
