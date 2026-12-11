using Microsoft.AspNetCore.Mvc;
using VendasIA.Api.Common;

namespace VendasIA.Api.Features.Clientes;

/// <summary>Clientes do vendedor autenticado. Sem [Authorize] explícito: a política global já exige token.</summary>
[ApiController]
[Route("api/v1/clientes")]
public sealed class ClientesController(ServicoClientes servico) : ControllerBase
{
    /// <summary>Lista paginada. <paramref name="busca"/> aceita nome (parcial) ou CPF/CNPJ/telefone (exato).</summary>
    [HttpGet]
    public Task<Pagina<ClienteResumo>> Listar(
        [FromQuery] string? busca, [FromQuery] Guid? tipoProdutoId,
        [FromQuery] int pagina = 1, [FromQuery] int tamanhoPagina = 20, CancellationToken ct = default) =>
        servico.ListarAsync(busca, tipoProdutoId, pagina, tamanhoPagina, ct);

    [HttpGet("{id:guid}")]
    public Task<ClienteDetalhe> Obter(Guid id, CancellationToken ct) => servico.ObterAsync(id, ct);

    [HttpPost]
    public async Task<ActionResult<ClienteDetalhe>> Criar(ClienteEntrada entrada, CancellationToken ct)
    {
        var criado = await servico.CriarAsync(entrada, ct);
        return CreatedAtAction(nameof(Obter), new { id = criado.Id }, criado);
    }

    [HttpPut("{id:guid}")]
    public Task<ClienteDetalhe> Atualizar(Guid id, ClienteEntrada entrada, CancellationToken ct) => servico.AtualizarAsync(id, entrada, ct);

    [HttpGet("{id:guid}/resumo-financeiro")]
    public Task<ResumoFinanceiro> Resumo(Guid id, CancellationToken ct) => servico.ResumoAsync(id, ct);

    [HttpGet("{id:guid}/compras")]
    public Task<IReadOnlyList<CompraHistorico>> Compras(Guid id, CancellationToken ct) => servico.HistoricoAsync(id, ct);
}
