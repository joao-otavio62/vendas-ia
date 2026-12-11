using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Tenancy;

namespace VendasIA.Api.Features.Ia;

public sealed record MensagemIaEntrada(Guid? SessaoId, string Texto);

public sealed class MensagemIaEntradaValidador : AbstractValidator<MensagemIaEntrada>
{
    public MensagemIaEntradaValidador() =>
        RuleFor(x => x.Texto).NotEmpty().MaximumLength(ServicoConversa.TamanhoMaximoMensagem).WithName("Mensagem");
}

/// <summary>Chat de cadastro assistido do painel web. Mensagens em menos de 2,5 s → 429.</summary>
[ApiController]
[Route("api/v1/ia")]
public sealed class IaController(ServicoConversa conversa, IContextoTenant tenant) : ControllerBase
{
    [HttpGet("sessao-ativa")]
    public async Task<ActionResult<RespostaConversa>> SessaoAtiva(CancellationToken ct)
    {
        var sessao = await conversa.ObterSessaoAtivaAsync(CanalConversa.Web, ct);
        return sessao is null ? NoContent() : Ok(sessao);
    }

    [HttpPost("mensagens")]
    public Task<RespostaConversa> Enviar(MensagemIaEntrada entrada, CancellationToken ct)
    {
        tenant.DefinirOrigem(OrigemRegistro.IA_Web);
        return conversa.ProcessarMensagemAsync(CanalConversa.Web, entrada.SessaoId, entrada.Texto, ct);
    }

    [HttpPost("sessoes/{id:guid}/confirmar")]
    public Task<RespostaConversa> Confirmar(Guid id, CancellationToken ct) => conversa.ConfirmarAsync(id, ct);

    [HttpPost("sessoes/{id:guid}/editar")]
    public Task<RespostaConversa> Editar(Guid id, CancellationToken ct) => conversa.EditarAsync(id, ct);

    [HttpPost("sessoes/{id:guid}/cancelar")]
    public Task<RespostaConversa> Cancelar(Guid id, CancellationToken ct) => conversa.CancelarAsync(id, ct);
}
