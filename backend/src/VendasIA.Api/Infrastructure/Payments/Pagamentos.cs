using System.Globalization;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Options;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Api.Infrastructure.Payments;

public sealed record SolicitacaoCheckout(Guid VendedorId, string Email, PlanoOpcoes Plano);

public interface IGatewayPagamento
{
    /// <summary>Cria a sessão de checkout e devolve a URL para onde o usuário deve ser redirecionado.</summary>
    Task<string> CriarCheckoutAsync(SolicitacaoCheckout solicitacao, CancellationToken ct);
}

/// <summary>
/// Stripe Checkout em modo assinatura, via API REST (sem SDK — uma dependência a menos).
/// O vínculo checkout → vendedor é o <c>client_reference_id</c>; a ativação só acontece no
/// webhook assinado, nunca no redirecionamento de sucesso (que o usuário pode forjar).
/// </summary>
public sealed class GatewayStripe(HttpClient http, IOptions<PagamentoOpcoes> opcoes) : IGatewayPagamento
{
    public async Task<string> CriarCheckoutAsync(SolicitacaoCheckout s, CancellationToken ct)
    {
        var o = opcoes.Value;
        if (string.IsNullOrWhiteSpace(o.StripeSecretKey) || string.IsNullOrWhiteSpace(s.Plano.GatewayPriceId))
        {
            throw new InvalidOperationException("Stripe não configurado (StripeSecretKey/GatewayPriceId ausentes).");
        }

        using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.stripe.com/v1/checkout/sessions")
        {
            Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["mode"] = "subscription",
                ["line_items[0][price]"] = s.Plano.GatewayPriceId,
                ["line_items[0][quantity]"] = "1",
                ["client_reference_id"] = s.VendedorId.ToString(),
                ["customer_email"] = s.Email,
                ["metadata[vendedor_id]"] = s.VendedorId.ToString(),
                ["subscription_data[metadata][vendedor_id]"] = s.VendedorId.ToString(),
                ["success_url"] = o.UrlSucesso,
                ["cancel_url"] = o.UrlCancelamento,
            }),
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", o.StripeSecretKey);

        // Chave de idempotência: reenvios da mesma solicitação não criam checkouts duplicados.
        req.Headers.Add("Idempotency-Key", $"checkout-{s.VendedorId}-{s.Plano.Codigo}-{DateTime.UtcNow:yyyyMMddHH}");

        using var resp = await http.SendAsync(req, ct);
        var corpo = await resp.Content.ReadAsStringAsync(ct);
        if (!resp.IsSuccessStatusCode)
        {
            // Não registrar o corpo: pode conter dados do cliente. Só o status.
            throw new HttpRequestException($"Stripe recusou a criação do checkout (HTTP {(int)resp.StatusCode}).");
        }

        using var json = JsonDocument.Parse(corpo);
        return json.RootElement.GetProperty("url").GetString()
            ?? throw new HttpRequestException("Stripe não retornou a URL do checkout.");
    }
}

/// <summary>
/// Somente para Development sem chave Stripe: devolve um link para uma página local que explica
/// como simular o webhook. NÃO ativa a conta — a ativação continua exigindo um webhook com
/// assinatura válida (veja scripts/simular-webhook-pagamento.sh).
/// </summary>
public sealed class GatewaySimulado(IOptions<PagamentoOpcoes> opcoes, ILogger<GatewaySimulado> logger) : IGatewayPagamento
{
    public Task<string> CriarCheckoutAsync(SolicitacaoCheckout s, CancellationToken ct)
    {
        logger.LogWarning("Gateway SIMULADO em uso — checkout fictício para o vendedor {VendedorId}", s.VendedorId);
        var baseUrl = new Uri(opcoes.Value.UrlSucesso).GetLeftPart(UriPartial.Authority);
        return Task.FromResult($"{baseUrl}/assinatura/simulada?vendedor={s.VendedorId}&plano={Uri.EscapeDataString(s.Plano.Codigo)}");
    }
}

/// <summary>
/// Verificação do header <c>Stripe-Signature</c> (formato <c>t=timestamp,v1=assinatura[,v1=...]</c>):
/// HMAC-SHA256 de <c>"{t}.{corpo bruto}"</c> com o segredo do endpoint, comparação em tempo
/// constante e janela de tolerância contra replay.
/// </summary>
public static class VerificadorAssinaturaStripe
{
    public static bool Valida(string corpoBruto, string? header, string segredo, DateTimeOffset agora, int toleranciaSegundos)
    {
        if (string.IsNullOrWhiteSpace(header) || string.IsNullOrWhiteSpace(segredo))
        {
            return false;
        }

        long? timestamp = null;
        var assinaturas = new List<string>();
        foreach (var parte in header.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            var kv = parte.Split('=', 2);
            if (kv.Length != 2)
            {
                continue;
            }

            if (kv[0] == "t" && long.TryParse(kv[1], NumberStyles.None, CultureInfo.InvariantCulture, out var t))
            {
                timestamp = t;
            }
            else if (kv[0] == "v1")
            {
                assinaturas.Add(kv[1]);
            }
        }

        if (timestamp is null || assinaturas.Count == 0)
        {
            return false;
        }

        if (Math.Abs(agora.ToUnixTimeSeconds() - timestamp.Value) > toleranciaSegundos)
        {
            return false;
        }

        var esperada = AssinaturaHmac.Sha256Hex(segredo, $"{timestamp.Value}.{corpoBruto}");
        return assinaturas.Any(a => AssinaturaHmac.IguaisTempoConstante(a, esperada));
    }
}
