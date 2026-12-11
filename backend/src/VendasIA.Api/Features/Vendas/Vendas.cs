using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Persistence;

namespace VendasIA.Api.Features.Vendas;

/// <summary>Item de venda. <see cref="ValorUnitario"/> opcional: se ausente, usa o preço base do catálogo.</summary>
public sealed record VendaItemEntrada(Guid TipoProdutoId, Guid ProdutoId, int Quantidade, decimal? ValorUnitario);

public sealed record VendaEntrada(Guid ClienteId, Guid TipoProdutoId, Guid ProdutoId, int Quantidade, decimal? ValorUnitario);

public sealed record VendaSaida(Guid Id, Guid ClienteId, Guid ProdutoId, string Produto, int Quantidade, decimal ValorUnitario, decimal ValorTotal, DateTimeOffset DataVenda);

/// <summary>Regras da venda — mesmas para o formulário manual e para a IA.</summary>
public sealed class VendaItemEntradaValidador : AbstractValidator<VendaItemEntrada>
{
    public VendaItemEntradaValidador()
    {
        RuleFor(x => x.TipoProdutoId).NotEmpty().WithName("Tipo de produto");
        RuleFor(x => x.ProdutoId).NotEmpty().WithName("Produto");
        RuleFor(x => x.Quantidade).InclusiveBetween(1, 100_000).WithName("Quantidade");
        RuleFor(x => x.ValorUnitario).GreaterThan(0).LessThan(10_000_000).When(x => x.ValorUnitario is not null).WithName("Valor unitário");
    }
}

public sealed class VendaEntradaValidador : AbstractValidator<VendaEntrada>
{
    public VendaEntradaValidador()
    {
        RuleFor(x => x.ClienteId).NotEmpty().WithName("Cliente");
        RuleFor(x => new VendaItemEntrada(x.TipoProdutoId, x.ProdutoId, x.Quantidade, x.ValorUnitario))
            .SetValidator(new VendaItemEntradaValidador())
            .OverridePropertyName("Item");
    }
}

public sealed class ServicoVendas(AppDbContext db, IValidator<VendaItemEntrada> validador, TimeProvider relogio)
{
    /// <summary>
    /// Valida o item contra o catálogo do vendedor (produto existe, está ativo e pertence ao tipo
    /// informado) e monta a venda com o preço congelado. Não salva — o chamador controla a transação.
    /// </summary>
    public async Task<Venda> MontarAsync(Guid clienteId, VendaItemEntrada item, CancellationToken ct)
    {
        await validador.ValidarOuFalharAsync(item, ct);

        var produto = await db.Produtos.Include(p => p.TipoProduto)
            .SingleOrDefaultAsync(p => p.Id == item.ProdutoId, ct) ?? throw new NaoEncontrado("Produto");

        if (produto.TipoProdutoId != item.TipoProdutoId)
        {
            throw new ErroValidacao(new Dictionary<string, string[]> { ["Produto"] = ["O produto não pertence ao tipo de produto selecionado."] });
        }

        if (!produto.Ativo || produto.TipoProduto?.Ativo != true)
        {
            throw new ErroValidacao(new Dictionary<string, string[]> { ["Produto"] = ["Produto inativo."] });
        }

        var unitario = decimal.Round(item.ValorUnitario ?? produto.PrecoBase, 2, MidpointRounding.AwayFromZero);
        return new Venda
        {
            ClienteId = clienteId,
            ProdutoId = produto.Id,
            Produto = produto,
            Quantidade = item.Quantidade,
            ValorUnitarioCongelado = unitario,
            ValorTotal = decimal.Round(unitario * item.Quantidade, 2, MidpointRounding.AwayFromZero),
            DataVenda = relogio.GetUtcNow(),
        };
    }

    public async Task<VendaSaida> RegistrarAsync(VendaEntrada e, CancellationToken ct)
    {
        if (!await db.Clientes.AnyAsync(c => c.Id == e.ClienteId, ct))
        {
            throw new NaoEncontrado("Cliente");
        }

        var venda = await MontarAsync(e.ClienteId, new VendaItemEntrada(e.TipoProdutoId, e.ProdutoId, e.Quantidade, e.ValorUnitario), ct);
        db.Vendas.Add(venda);
        await db.SaveChangesAsync(ct);
        return new VendaSaida(venda.Id, venda.ClienteId, venda.ProdutoId, venda.Produto!.Nome, venda.Quantidade, venda.ValorUnitarioCongelado, venda.ValorTotal, venda.DataVenda);
    }
}

[ApiController]
[Route("api/v1/vendas")]
public sealed class VendasController(ServicoVendas servico) : ControllerBase
{
    /// <summary>Registro manual de venda para um cliente existente.</summary>
    [HttpPost]
    public async Task<ActionResult<VendaSaida>> Registrar(VendaEntrada entrada, CancellationToken ct) =>
        Created($"/api/v1/clientes/{entrada.ClienteId}/compras", await servico.RegistrarAsync(entrada, ct));
}
