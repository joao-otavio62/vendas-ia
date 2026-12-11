using System.Globalization;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace VendasIA.Api.Common;

/// <summary>
/// Executa o <see cref="IValidator{T}"/> registrado para cada argumento de action antes do
/// controller rodar. É a mesma regra usada pelo motor de IA (RNF03): manual e IA passam
/// pelos mesmos validadores.
/// </summary>
public sealed class FiltroValidacao(IServiceProvider services) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext ctx, ActionExecutionDelegate next)
    {
        foreach (var arg in ctx.ActionArguments.Values)
        {
            if (arg is null)
            {
                continue;
            }

            var tipoValidador = typeof(IValidator<>).MakeGenericType(arg.GetType());
            if (services.GetService(tipoValidador) is not IValidator validador)
            {
                continue;
            }

            var resultado = await validador.ValidateAsync(new ValidationContext<object>(arg), ctx.HttpContext.RequestAborted);
            if (!resultado.IsValid)
            {
                ctx.Result = new BadRequestObjectResult(new ValidationProblemDetails(resultado.ToDictionary())
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Dados inválidos.",
                });
                return;
            }
        }

        await next();
    }
}

public static class ValidacaoExtensions
{
    /// <summary>Valida e lança <see cref="ErroValidacao"/> (vira 400 ProblemDetails).</summary>
    public static async Task ValidarOuFalharAsync<T>(this IValidator<T> validador, T instancia, CancellationToken ct)
    {
        var r = await validador.ValidateAsync(instancia, ct);
        if (!r.IsValid)
        {
            throw new ErroValidacao(r.ToDictionary());
        }
    }
}

public static class TextoUtil
{
    /// <summary>Minúsculas, sem acentos e com espaços colapsados — para comparação tolerante.</summary>
    public static string Normalizar(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto))
        {
            return string.Empty;
        }

        var decomposto = texto.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposto.Length);
        var ultimoEspaco = false;
        foreach (var c in decomposto)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            if (char.IsWhiteSpace(c))
            {
                if (!ultimoEspaco)
                {
                    sb.Append(' ');
                }

                ultimoEspaco = true;
                continue;
            }

            ultimoEspaco = false;
            sb.Append(c);
        }

        return sb.ToString().Normalize(NormalizationForm.FormC);
    }

    /// <summary>Escapa curingas de LIKE/ILIKE para que a busca do usuário seja literal.</summary>
    public static string EscaparLike(string termo) =>
        termo.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}

public sealed record Pagina<T>(IReadOnlyList<T> Itens, int PaginaAtual, int TamanhoPagina, int TotalItens)
{
    public int TotalPaginas => TamanhoPagina == 0 ? 0 : (int)Math.Ceiling(TotalItens / (double)TamanhoPagina);
}
