using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Features.Auth;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Api.Features.Admin;

public sealed record ContaTesteEntrada(string Nome, string Email, string Senha, string? TelefoneWhatsApp);

public sealed class ContaTesteEntradaValidador : AbstractValidator<ContaTesteEntrada>
{
    public ContaTesteEntradaValidador()
    {
        RuleFor(x => x.Nome).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(254);
        RuleFor(x => x.Senha).SenhaForte();
        RuleFor(x => x.TelefoneWhatsApp).Must(t => TelefoneUtil.Normalizar(t) is not null)
            .When(x => !string.IsNullOrWhiteSpace(x.TelefoneWhatsApp)).WithMessage("Telefone inválido.");
    }
}

/// <summary>Aba "Cadastro Teste" (RF02): contas de demonstração já ativas, sem transação real. Somente Admin.</summary>
[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/v1/admin/contas-teste")]
public sealed class AdminController(AppDbContext db, IHashSenha hash, TimeProvider relogio, ILogger<AdminController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<UsuarioSaida>> Listar(CancellationToken ct) =>
        (await db.Vendedores.AsNoTracking().Where(v => v.ContaDemonstracao).OrderByDescending(v => v.CriadoEm).Take(200).ToListAsync(ct))
            .Select(AuthController.ParaUsuario).ToList();

    [HttpPost]
    public async Task<ActionResult<UsuarioSaida>> Criar(ContaTesteEntrada e, CancellationToken ct)
    {
        var email = e.Email.Trim().ToLowerInvariant();
        var tel = TelefoneUtil.Normalizar(e.TelefoneWhatsApp);
        if (await db.Vendedores.AnyAsync(v => v.Email == email, ct))
        {
            throw new Conflito("Já existe uma conta com este e-mail.");
        }

        if (tel is not null && await db.Vendedores.AnyAsync(v => v.TelefoneWhatsApp == tel, ct))
        {
            throw new Conflito("Este WhatsApp já está vinculado a outra conta.");
        }

        var v = new Vendedor
        {
            Nome = e.Nome.Trim(),
            Email = email,
            SenhaHash = hash.Gerar(e.Senha),
            TelefoneWhatsApp = tel,
            StatusAssinatura = StatusAssinatura.Ativo,
            Role = Roles.Vendedor,
            PlanoCodigo = "demonstracao",
            ContaDemonstracao = true,
            CriadoEm = relogio.GetUtcNow(),
        };
        db.Vendedores.Add(v);
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Conta de demonstração {VendedorId} criada pelo admin {AdminId}", v.Id, User.VendedorId());
        return Created($"/api/v1/admin/contas-teste/{v.Id}", AuthController.ParaUsuario(v));
    }
}
