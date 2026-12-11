using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Persistence;

namespace VendasIA.Api.Infrastructure.Security;

public interface IHashSenha
{
    string Gerar(string senha);
    bool Verificar(string senha, string hash);
}

/// <summary>BCrypt com work factor 12 (~250 ms por verificação em hardware comum).</summary>
public sealed class HashSenhaBCrypt : IHashSenha
{
    private const int WorkFactor = 12;

    // Hash fixo usado quando o e-mail não existe, para que login com e-mail inexistente
    // leve o mesmo tempo que com senha errada (evita enumeração de contas por tempo de resposta).
    internal static readonly string HashFicticio = BCrypt.Net.BCrypt.HashPassword("senha-ficticia-para-tempo-constante", WorkFactor);

    public string Gerar(string senha) => BCrypt.Net.BCrypt.HashPassword(senha, WorkFactor);

    public bool Verificar(string senha, string hash) => BCrypt.Net.BCrypt.Verify(senha, hash);
}

public sealed record ParTokens(string AccessToken, DateTimeOffset AccessExpiraEm, string RefreshToken, DateTimeOffset RefreshExpiraEm);

public interface IServicoTokens
{
    Task<ParTokens> EmitirAsync(Vendedor vendedor, Guid? familia, CancellationToken ct);
    Task<(Vendedor Vendedor, ParTokens Tokens)> RenovarAsync(string refreshToken, CancellationToken ct);
    Task RevogarAsync(string refreshToken, CancellationToken ct);
}

public sealed class ServicoTokens(
    AppDbContext db,
    IOptions<JwtOpcoes> opcoes,
    TimeProvider relogio,
    ILogger<ServicoTokens> logger) : IServicoTokens
{
    private readonly JwtOpcoes _o = opcoes.Value;

    public async Task<ParTokens> EmitirAsync(Vendedor vendedor, Guid? familia, CancellationToken ct)
    {
        var agora = relogio.GetUtcNow();
        var expAccess = agora.AddMinutes(_o.AccessTokenMinutos);

        var credenciais = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_o.Segredo)), SecurityAlgorithms.HmacSha256);

        var jwt = new JwtSecurityToken(
            issuer: _o.Emissor,
            audience: _o.Audiencia,
            claims:
            [
                new Claim(JwtRegisteredClaimNames.Sub, vendedor.Id.ToString()),
                new Claim(JwtRegisteredClaimNames.Email, vendedor.Email),
                new Claim(JwtRegisteredClaimNames.Name, vendedor.Nome),
                new Claim("role", vendedor.Role),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            ],
            notBefore: agora.UtcDateTime,
            expires: expAccess.UtcDateTime,
            signingCredentials: credenciais);

        var refreshPlano = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64));
        var expRefresh = agora.AddDays(_o.RefreshTokenDias);
        db.RefreshTokens.Add(new RefreshToken
        {
            VendedorId = vendedor.Id,
            TokenHash = AssinaturaHmac.HashSha256(refreshPlano),
            Familia = familia ?? Guid.NewGuid(),
            CriadoEm = agora,
            ExpiraEm = expRefresh,
        });
        await db.SaveChangesAsync(ct);

        return new ParTokens(new JwtSecurityTokenHandler().WriteToken(jwt), expAccess, refreshPlano, expRefresh);
    }

    public async Task<(Vendedor Vendedor, ParTokens Tokens)> RenovarAsync(string refreshToken, CancellationToken ct)
    {
        var hash = AssinaturaHmac.HashSha256(refreshToken);
        var agora = relogio.GetUtcNow();
        var registro = await db.RefreshTokens.SingleOrDefaultAsync(r => r.TokenHash == hash, ct)
            ?? throw Invalido();

        if (registro.RevogadoEm is not null)
        {
            // Token já rotacionado sendo reutilizado = provável roubo. Revoga a família inteira.
            logger.LogWarning("Reuso de refresh token detectado; revogando família {Familia}", registro.Familia);
            await db.RefreshTokens
                .Where(r => r.Familia == registro.Familia && r.RevogadoEm == null)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevogadoEm, agora), ct);
            throw Invalido();
        }

        if (registro.ExpiraEm <= agora)
        {
            throw Invalido();
        }

        var vendedor = await db.Vendedores.SingleOrDefaultAsync(v => v.Id == registro.VendedorId, ct)
            ?? throw Invalido();
        if (vendedor.StatusAssinatura != StatusAssinatura.Ativo)
        {
            throw new ErroNegocio(StatusCodes.Status403Forbidden, "Assinatura inativa.", "Regularize o pagamento para continuar usando a plataforma.");
        }

        registro.RevogadoEm = agora;
        var novos = await EmitirAsync(vendedor, registro.Familia, ct);
        return (vendedor, novos);
    }

    public async Task RevogarAsync(string refreshToken, CancellationToken ct)
    {
        var hash = AssinaturaHmac.HashSha256(refreshToken);
        var agora = relogio.GetUtcNow();
        var registro = await db.RefreshTokens.SingleOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (registro is null)
        {
            return;
        }

        await db.RefreshTokens
            .Where(r => r.Familia == registro.Familia && r.RevogadoEm == null)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevogadoEm, agora), ct);
    }

    private static ErroNegocio Invalido() =>
        new(StatusCodes.Status401Unauthorized, "Sessão expirada. Faça login novamente.");
}
