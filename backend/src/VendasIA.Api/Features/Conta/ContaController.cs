using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Common;
using VendasIA.Api.Features.Auth;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Persistence;

namespace VendasIA.Api.Features.Conta;

public sealed record WhatsAppEntrada(string? TelefoneWhatsApp);
public sealed record PlanoPublico(string Codigo, string Nome, decimal PrecoMensal, string Descricao, IReadOnlyList<string> Recursos, bool Destaque);

public sealed class WhatsAppEntradaValidador : AbstractValidator<WhatsAppEntrada>
{
    public WhatsAppEntradaValidador() =>
        RuleFor(x => x.TelefoneWhatsApp).Must(t => TelefoneUtil.Normalizar(t) is not null)
            .When(x => !string.IsNullOrWhiteSpace(x.TelefoneWhatsApp)).WithMessage("Telefone inválido. Use DDD + número.");
}

[ApiController]
[Route("api/v1/conta")]
public sealed class ContaController(AppDbContext db) : ControllerBase
{
    /// <summary>Vincula (ou remove, se vazio) o WhatsApp do vendedor — é por ele que o webhook identifica o tenant.</summary>
    [HttpPut("whatsapp")]
    public async Task<UsuarioSaida> AtualizarWhatsApp(WhatsAppEntrada e, CancellationToken ct)
    {
        var id = User.VendedorId();
        var tel = TelefoneUtil.Normalizar(e.TelefoneWhatsApp);
        if (tel is not null && await db.Vendedores.AnyAsync(v => v.TelefoneWhatsApp == tel && v.Id != id, ct))
        {
            throw new Conflito("Este WhatsApp já está vinculado a outra conta.");
        }

        var v = await db.Vendedores.SingleAsync(x => x.Id == id, ct);
        v.TelefoneWhatsApp = tel;
        await db.SaveChangesAsync(ct);
        return AuthController.ParaUsuario(v);
    }
}

/// <summary>Dados públicos da landing page (planos). Sem o id de preço do gateway.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/publico")]
public sealed class PublicoController(IOptions<PagamentoOpcoes> opcoes) : ControllerBase
{
    [HttpGet("planos")]
    [ResponseCache(Duration = 300, Location = ResponseCacheLocation.Any)]
    public IReadOnlyList<PlanoPublico> Planos() =>
        opcoes.Value.Planos.Select(p => new PlanoPublico(p.Codigo, p.Nome, p.PrecoMensal, p.Descricao, p.Recursos, p.Destaque)).ToList();
}
