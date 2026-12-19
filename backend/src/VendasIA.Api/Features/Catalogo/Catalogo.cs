using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Persistence;

namespace VendasIA.Api.Features.Catalogo;

public sealed record TipoProdutoEntrada(string Nome, bool Ativo = true);
public sealed record TipoProdutoSaida(Guid Id, string Nome, bool Ativo, int QuantidadeProdutos);

public sealed record ProdutoEntrada(Guid TipoProdutoId, string Nome, decimal PrecoBase, int QuantidadeParcelas, bool Ativo = true);
public sealed record ProdutoSaida(Guid Id, Guid TipoProdutoId, string TipoProdutoNome, string Nome, decimal PrecoBase, int? QuantidadeParcelas, bool Ativo);

public sealed class TipoProdutoEntradaValidador : AbstractValidator<TipoProdutoEntrada>
{
    public TipoProdutoEntradaValidador() => RuleFor(x => x.Nome).NotEmpty().MaximumLength(100).WithName("Nome");
}

public sealed class ProdutoEntradaValidador : AbstractValidator<ProdutoEntrada>
{
    public ProdutoEntradaValidador()
    {
        RuleFor(x => x.TipoProdutoId).NotEmpty().WithName("Tipo de produto");
        RuleFor(x => x.Nome).NotEmpty().MaximumLength(150).WithName("Nome");
        RuleFor(x => x.PrecoBase).GreaterThan(0).LessThan(10_000_000).PrecisionScale(14, 2, true).WithName("Preço base");
        RuleFor(x => x.QuantidadeParcelas).GreaterThanOrEqualTo(1).WithName("Quantidade de parcelas");
    }
}

[ApiController]
[Route("api/v1/tipos-produto")]
public sealed class TiposProdutoController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<TipoProdutoSaida>> Listar([FromQuery] bool incluirInativos = false, CancellationToken ct = default) =>
        await db.TiposProduto.AsNoTracking()
            .Where(t => incluirInativos || t.Ativo)
            .OrderBy(t => t.Nome)
            .Select(t => new TipoProdutoSaida(t.Id, t.Nome, t.Ativo, t.Produtos.Count(p => p.Ativo)))
            .ToListAsync(ct);

    [HttpPost]
    public async Task<ActionResult<TipoProdutoSaida>> Criar(TipoProdutoEntrada e, CancellationToken ct)
    {
        await GarantirNomeUnicoAsync(e.Nome, null, ct);
        var tipo = new TipoProduto { Nome = e.Nome.Trim(), Ativo = e.Ativo };
        db.TiposProduto.Add(tipo);
        await db.SaveChangesAsync(ct);
        return Created($"/api/v1/tipos-produto/{tipo.Id}", new TipoProdutoSaida(tipo.Id, tipo.Nome, tipo.Ativo, 0));
    }

    [HttpPut("{id:guid}")]
    public async Task<TipoProdutoSaida> Atualizar(Guid id, TipoProdutoEntrada e, CancellationToken ct)
    {
        var tipo = await db.TiposProduto.SingleOrDefaultAsync(t => t.Id == id, ct) ?? throw new NaoEncontrado("Tipo de produto");
        await GarantirNomeUnicoAsync(e.Nome, id, ct);
        tipo.Nome = e.Nome.Trim();
        tipo.Ativo = e.Ativo;
        await db.SaveChangesAsync(ct);
        var qtd = await db.Produtos.CountAsync(p => p.TipoProdutoId == id && p.Ativo, ct);
        return new TipoProdutoSaida(tipo.Id, tipo.Nome, tipo.Ativo, qtd);
    }

    /// <summary>Inativação lógica: o histórico de vendas continua apontando para o tipo.</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Inativar(Guid id, CancellationToken ct)
    {
        var tipo = await db.TiposProduto.SingleOrDefaultAsync(t => t.Id == id, ct) ?? throw new NaoEncontrado("Tipo de produto");
        tipo.Ativo = false;
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task GarantirNomeUnicoAsync(string nome, Guid? ignorar, CancellationToken ct)
    {
        var n = nome.Trim().ToLower();
        if (await db.TiposProduto.AnyAsync(t => t.Nome.ToLower() == n && t.Id != ignorar, ct))
        {
            throw new Conflito("Já existe um tipo de produto com este nome.");
        }
    }
}

[ApiController]
[Route("api/v1/produtos")]
public sealed class ProdutosController(AppDbContext db) : ControllerBase
{
    /// <summary>
    /// Lista produtos. Com <paramref name="tipoProdutoId"/>, retorna só os da categoria — é o que
    /// alimenta o select dependente (Tipo → Produto) dos formulários.
    /// </summary>
    [HttpGet]
    public async Task<IReadOnlyList<ProdutoSaida>> Listar([FromQuery] Guid? tipoProdutoId, [FromQuery] bool incluirInativos = false, CancellationToken ct = default) =>
        await db.Produtos.AsNoTracking()
            .Where(p => (tipoProdutoId == null || p.TipoProdutoId == tipoProdutoId) && (incluirInativos || (p.Ativo && p.TipoProduto!.Ativo)))
            .OrderBy(p => p.TipoProduto!.Nome).ThenBy(p => p.Nome)
            .Select(p => new ProdutoSaida(p.Id, p.TipoProdutoId, p.TipoProduto!.Nome, p.Nome, p.PrecoBase, p.QuantidadeParcelas, p.Ativo))
            .ToListAsync(ct);

    [HttpPost]
    public async Task<ActionResult<ProdutoSaida>> Criar(ProdutoEntrada e, CancellationToken ct)
    {
        var tipo = await ObterTipoAsync(e.TipoProdutoId, ct);
        await GarantirNomeUnicoAsync(e, null, ct);
        var p = new Produto
        {
            TipoProdutoId = tipo.Id,
            Nome = e.Nome.Trim(),
            PrecoBase = e.PrecoBase,
            QuantidadeParcelas = e.QuantidadeParcelas,
            Ativo = e.Ativo,
        };
        db.Produtos.Add(p);
        await db.SaveChangesAsync(ct);
        return Created($"/api/v1/produtos/{p.Id}",
            new ProdutoSaida(p.Id, tipo.Id, tipo.Nome, p.Nome, p.PrecoBase, p.QuantidadeParcelas, p.Ativo));
    }

    [HttpPut("{id:guid}")]
    public async Task<ProdutoSaida> Atualizar(Guid id, ProdutoEntrada e, CancellationToken ct)
    {
        var p = await db.Produtos.SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NaoEncontrado("Produto");
        var tipo = await ObterTipoAsync(e.TipoProdutoId, ct);
        await GarantirNomeUnicoAsync(e, id, ct);
        p.TipoProdutoId = tipo.Id;
        p.Nome = e.Nome.Trim();
        p.PrecoBase = e.PrecoBase; // vendas antigas não mudam: o preço delas está congelado.
        p.QuantidadeParcelas = e.QuantidadeParcelas;
        p.Ativo = e.Ativo;
        await db.SaveChangesAsync(ct);
        return new ProdutoSaida(p.Id, tipo.Id, tipo.Nome, p.Nome, p.PrecoBase, p.QuantidadeParcelas, p.Ativo);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Inativar(Guid id, CancellationToken ct)
    {
        var p = await db.Produtos.SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NaoEncontrado("Produto");
        p.Ativo = false;
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    // O filtro de tenant garante que um TipoProdutoId de outro vendedor resulte em 404.
    private async Task<TipoProduto> ObterTipoAsync(Guid id, CancellationToken ct) =>
        await db.TiposProduto.SingleOrDefaultAsync(t => t.Id == id, ct) ?? throw new NaoEncontrado("Tipo de produto");

    private async Task GarantirNomeUnicoAsync(ProdutoEntrada e, Guid? ignorar, CancellationToken ct)
    {
        var n = e.Nome.Trim().ToLower();
        if (await db.Produtos.AnyAsync(p => p.TipoProdutoId == e.TipoProdutoId && p.Nome.ToLower() == n && p.Id != ignorar, ct))
        {
            throw new Conflito("Já existe um produto com este nome nesta categoria.");
        }
    }
}
