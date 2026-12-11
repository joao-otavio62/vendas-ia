using System.Security.Claims;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace VendasIA.Api.Common;

/// <summary>Erro de regra de negócio que vira um ProblemDetails com status explícito.</summary>
public class ErroNegocio(int status, string titulo, string? detalhe = null) : Exception(detalhe ?? titulo)
{
    public int Status { get; } = status;
    public string Titulo { get; } = titulo;
    public string? Detalhe { get; } = detalhe;
}

public sealed class NaoEncontrado(string recurso) : ErroNegocio(StatusCodes.Status404NotFound, $"{recurso} não encontrado.");

public sealed class Conflito(string detalhe) : ErroNegocio(StatusCodes.Status409Conflict, "Conflito.", detalhe);

public sealed class CooldownAtivo(int esperarMs) : ErroNegocio(
    StatusCodes.Status429TooManyRequests,
    "Calma, estou processando sua mensagem anterior.",
    $"Aguarde {Math.Ceiling(esperarMs / 1000.0):0} segundo(s) antes de enviar outra mensagem para a IA.")
{
    public int EsperarMs { get; } = esperarMs;
}

public sealed class ErroValidacao(IDictionary<string, string[]> erros) : Exception("Dados inválidos.")
{
    public IDictionary<string, string[]> Erros { get; } = erros;
}

/// <summary>
/// Converte exceções em RFC 7807 (ProblemDetails). Erros inesperados nunca expõem detalhes
/// internos ao cliente — o motivo real vai só para o log, com o traceId para correlação.
/// </summary>
public sealed class ManipuladorErros(ILogger<ManipuladorErros> logger, IProblemDetailsService problemDetails) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception ex, CancellationToken ct)
    {
        ProblemDetails pd;
        switch (ex)
        {
            case ErroValidacao v:
                pd = new ValidationProblemDetails(v.Erros) { Status = StatusCodes.Status400BadRequest, Title = "Dados inválidos." };
                break;
            case CooldownAtivo c:
                ctx.Response.Headers.RetryAfter = Math.Ceiling(c.EsperarMs / 1000.0).ToString("0");
                pd = new ProblemDetails { Status = c.Status, Title = c.Titulo, Detail = c.Detalhe };
                pd.Extensions["esperarMs"] = c.EsperarMs;
                break;
            case ErroNegocio n:
                pd = new ProblemDetails { Status = n.Status, Title = n.Titulo, Detail = n.Detalhe };
                break;
            case Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException:
                pd = new ProblemDetails { Status = StatusCodes.Status409Conflict, Title = "O registro foi alterado por outra operação. Recarregue e tente novamente." };
                break;
            default:
                logger.LogError(ex, "Erro não tratado em {Metodo} {Rota}", ctx.Request.Method, ctx.Request.Path.Value);
                pd = new ProblemDetails { Status = StatusCodes.Status500InternalServerError, Title = "Erro interno. Tente novamente em instantes." };
                break;
        }

        ctx.Response.StatusCode = pd.Status ?? 500;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext { HttpContext = ctx, ProblemDetails = pd, Exception = ex });
    }
}

public static class ClaimsExtensions
{
    public static Guid VendedorId(this ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue("sub"), out var id)
            ? id
            : throw new ErroNegocio(StatusCodes.Status401Unauthorized, "Não autenticado.");
}
