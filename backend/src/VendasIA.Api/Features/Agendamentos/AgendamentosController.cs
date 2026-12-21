using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Persistence;

namespace VendasIA.Api.Features.Agendamentos;

public sealed record AgendamentoEntrada(
    Guid? ClienteId,
    string Titulo,
    string? Descricao,
    TipoAcaoAgendamento TipoAcao,
    DateTimeOffset Quando);

public sealed record AgendamentoSaida(
    Guid Id,
    Guid? ClienteId,
    string Titulo,
    string? Descricao,
    TipoAcaoAgendamento TipoAcao,
    DateTimeOffset Quando,
    StatusAgendamento Status,
    DateTimeOffset? NotificadoEm);

[ApiController]
[Route("api/v1/agendamentos")]
public sealed class AgendamentosController(AppDbContext db, TimeProvider relogio) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<AgendamentoSaida>> Listar(CancellationToken ct) =>
        await db.Agendamentos.AsNoTracking()
            .OrderBy(a => a.Quando)
            .Select(a => new AgendamentoSaida(a.Id, a.ClienteId, a.Titulo, a.Descricao, a.TipoAcao, a.Quando, a.Status, a.NotificadoEm))
            .ToListAsync(ct);

    [HttpPost]
    public async Task<ActionResult<AgendamentoSaida>> Criar(AgendamentoEntrada entrada, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(entrada.Titulo) || entrada.Titulo.Length > 200)
        {
            return ValidationProblem("O título é obrigatório e deve ter no máximo 200 caracteres.");
        }

        if (entrada.Quando <= relogio.GetUtcNow())
        {
            return ValidationProblem("A data e hora do agendamento devem estar no futuro.");
        }

        if (entrada.ClienteId is Guid clienteId &&
            !await db.Clientes.AnyAsync(c => c.Id == clienteId, ct))
        {
            return NotFound("Cliente");
        }

        var agendamento = new Agendamento
        {
            ClienteId = entrada.ClienteId,
            Titulo = entrada.Titulo.Trim(),
            Descricao = entrada.Descricao?.Trim(),
            TipoAcao = entrada.TipoAcao,
            Quando = entrada.Quando,
            CriadoEm = relogio.GetUtcNow(),
        };
        db.Agendamentos.Add(agendamento);
        await db.SaveChangesAsync(ct);
        return Ok(new AgendamentoSaida(agendamento.Id, agendamento.ClienteId, agendamento.Titulo, agendamento.Descricao,
            agendamento.TipoAcao, agendamento.Quando, agendamento.Status, agendamento.NotificadoEm));
    }

    [HttpPost("{id:guid}/concluir")]
    public async Task<IActionResult> Concluir(Guid id, CancellationToken ct)
    {
        var a = await db.Agendamentos.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (a is null) return NotFound();
        a.Status = StatusAgendamento.Concluido;
        await db.SaveChangesAsync(ct);
        return Ok();
    }

    [HttpPost("{id:guid}/cancelar")]
    public async Task<IActionResult> Cancelar(Guid id, CancellationToken ct)
    {
        var a = await db.Agendamentos.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (a is null) return NotFound();
        a.Status = StatusAgendamento.Cancelado;
        await db.SaveChangesAsync(ct);
        return Ok();
    }
}
