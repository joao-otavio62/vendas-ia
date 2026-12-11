using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Payments;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Api.Features.Auth;

public sealed record PreCadastroEntrada(string Nome, string Email, string Senha, string? TelefoneWhatsApp, string Plano);
public sealed record PreCadastroSaida(Guid VendedorId, string CheckoutUrl);
public sealed record LoginEntrada(string Email, string Senha);
public sealed record SessaoSaida(string AccessToken, DateTimeOffset ExpiraEm, UsuarioSaida Usuario);
public sealed record UsuarioSaida(Guid Id, string Nome, string Email, string Role, string? TelefoneWhatsApp, StatusAssinatura StatusAssinatura, string? Plano);

public static class RegrasSenha
{
    public static IRuleBuilderOptions<T, string> SenhaForte<T>(this IRuleBuilder<T, string> regra) =>
        regra.NotEmpty().MinimumLength(10).MaximumLength(72) // BCrypt ignora bytes após o 72º
            .Matches("[A-Za-z]").WithMessage("A senha deve conter letras.")
            .Matches("[0-9]").WithMessage("A senha deve conter números.");
}

public sealed class PreCadastroEntradaValidador : AbstractValidator<PreCadastroEntrada>
{
    public PreCadastroEntradaValidador()
    {
        RuleFor(x => x.Nome).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(254);
        RuleFor(x => x.Senha).SenhaForte();
        RuleFor(x => x.TelefoneWhatsApp).Must(t => TelefoneUtil.Normalizar(t) is not null)
            .When(x => !string.IsNullOrWhiteSpace(x.TelefoneWhatsApp)).WithMessage("Telefone inválido.");
        RuleFor(x => x.Plano).NotEmpty().MaximumLength(40);
    }
}

public sealed class LoginEntradaValidador : AbstractValidator<LoginEntrada>
{
    public LoginEntradaValidador()
    {
        RuleFor(x => x.Email).NotEmpty().MaximumLength(254);
        RuleFor(x => x.Senha).NotEmpty().MaximumLength(128);
    }
}

/// <summary>
/// Autenticação. O access token (15 min) volta no corpo e fica só em memória no front; o refresh
/// token vai em cookie httpOnly + Secure + SameSite=Strict, restrito ao caminho /api/v1/auth —
/// JavaScript nunca o lê (mitiga roubo de sessão via XSS).
/// </summary>
[ApiController]
[Route("api/v1/auth")]
public sealed class AuthController(
    AppDbContext db,
    IHashSenha hashSenha,
    IServicoTokens tokens,
    IGatewayPagamento gateway,
    IOptions<PagamentoOpcoes> pagamentos,
    IOptions<JwtOpcoes> jwt,
    TimeProvider relogio,
    IWebHostEnvironment ambiente) : ControllerBase
{
    internal const string CookieRefresh = "vendasia_rt";

    [HttpPost("pre-cadastro")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<PreCadastroSaida>> PreCadastro(PreCadastroEntrada e, CancellationToken ct)
    {
        var plano = pagamentos.Value.Planos.FirstOrDefault(p => string.Equals(p.Codigo, e.Plano, StringComparison.OrdinalIgnoreCase))
            ?? throw new ErroValidacao(new Dictionary<string, string[]> { ["Plano"] = ["Plano inválido."] });

        var email = e.Email.Trim().ToLowerInvariant();
        var telefone = TelefoneUtil.Normalizar(e.TelefoneWhatsApp);
        var existente = await db.Vendedores.SingleOrDefaultAsync(v => v.Email == email, ct);

        Vendedor vendedor;
        if (existente is not null)
        {
            // Retomar um cadastro pendente exige a mesma senha; caso contrário, resposta genérica.
            if (existente.StatusAssinatura != StatusAssinatura.PendentePagamento || !hashSenha.Verificar(e.Senha, existente.SenhaHash))
            {
                throw new Conflito("Não foi possível concluir o cadastro com estes dados. Se você já tem conta, faça login.");
            }

            vendedor = existente;
            vendedor.PlanoCodigo = plano.Codigo;
        }
        else
        {
            if (telefone is not null && await db.Vendedores.AnyAsync(v => v.TelefoneWhatsApp == telefone, ct))
            {
                throw new Conflito("Este WhatsApp já está vinculado a outra conta.");
            }

            vendedor = new Vendedor
            {
                Nome = e.Nome.Trim(),
                Email = email,
                SenhaHash = hashSenha.Gerar(e.Senha),
                TelefoneWhatsApp = telefone,
                StatusAssinatura = StatusAssinatura.PendentePagamento,
                Role = Roles.Vendedor,
                PlanoCodigo = plano.Codigo,
                CriadoEm = relogio.GetUtcNow(),
            };
            db.Vendedores.Add(vendedor);
        }

        await db.SaveChangesAsync(ct);
        var url = await gateway.CriarCheckoutAsync(new SolicitacaoCheckout(vendedor.Id, vendedor.Email, plano), ct);
        return Ok(new PreCadastroSaida(vendedor.Id, url));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<SessaoSaida>> Login(LoginEntrada e, CancellationToken ct)
    {
        var email = e.Email.Trim().ToLowerInvariant();
        var v = await db.Vendedores.SingleOrDefaultAsync(x => x.Email == email, ct);

        // Verifica sempre (hash fictício se o e-mail não existe) para tempo de resposta uniforme.
        var senhaOk = hashSenha.Verificar(e.Senha, v?.SenhaHash ?? HashSenhaBCrypt.HashFicticio);
        if (v is null || !senhaOk)
        {
            throw new ErroNegocio(StatusCodes.Status401Unauthorized, "E-mail ou senha inválidos.");
        }

        if (v.StatusAssinatura != StatusAssinatura.Ativo)
        {
            throw new ErroNegocio(StatusCodes.Status403Forbidden,
                v.StatusAssinatura == StatusAssinatura.PendentePagamento ? "Pagamento pendente." : "Assinatura inativa.",
                "O acesso é liberado assim que o pagamento for confirmado pelo gateway.");
        }

        var par = await tokens.EmitirAsync(v, null, ct);
        DefinirCookie(par);
        return new SessaoSaida(par.AccessToken, par.AccessExpiraEm, ParaUsuario(v));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting("refresh")]
    public async Task<ActionResult<SessaoSaida>> Refresh(CancellationToken ct)
    {
        if (!Request.Cookies.TryGetValue(CookieRefresh, out var rt) || string.IsNullOrEmpty(rt))
        {
            return Unauthorized();
        }

        var (v, par) = await tokens.RenovarAsync(rt, ct);
        DefinirCookie(par);
        return new SessaoSaida(par.AccessToken, par.AccessExpiraEm, ParaUsuario(v));
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        if (Request.Cookies.TryGetValue(CookieRefresh, out var rt) && !string.IsNullOrEmpty(rt))
        {
            await tokens.RevogarAsync(rt, ct);
        }

        Response.Cookies.Delete(CookieRefresh, OpcoesCookie(DateTimeOffset.UnixEpoch));
        return NoContent();
    }

    [HttpGet("me")]
    public async Task<UsuarioSaida> Eu(CancellationToken ct)
    {
        var id = User.VendedorId();
        var v = await db.Vendedores.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NaoEncontrado("Usuário");
        return ParaUsuario(v);
    }

    internal static UsuarioSaida ParaUsuario(Vendedor v) =>
        new(v.Id, v.Nome, v.Email, v.Role, v.TelefoneWhatsApp, v.StatusAssinatura, v.PlanoCodigo);

    private void DefinirCookie(ParTokens par) =>
        Response.Cookies.Append(CookieRefresh, par.RefreshToken, OpcoesCookie(par.RefreshExpiraEm));

    private CookieOptions OpcoesCookie(DateTimeOffset expira) => new()
    {
        HttpOnly = true,
        // Em Development o front roda em http://localhost via proxy; em produção, só HTTPS.
        Secure = !ambiente.IsDevelopment(),
        SameSite = SameSiteMode.Strict,
        Path = "/api/v1/auth",
        Expires = expira,
        IsEssential = true,
    };
}
