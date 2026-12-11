using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Payments;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Security;
using VendasIA.Api.Infrastructure.WhatsApp;

namespace VendasIA.Api.Features.Webhooks;

/// <summary>
/// Webhooks públicos ([AllowAnonymous]) — a autenticação é a assinatura HMAC do corpo bruto.
/// Sem rate limit por IP (os remetentes são poucos IPs da Meta/Stripe); o limite é o tamanho do corpo.
/// </summary>
[ApiController]
[AllowAnonymous]
[DisableRateLimiting]
[Route("api/v1/webhooks")]
public sealed class WebhooksController(ILogger<WebhooksController> logger) : ControllerBase
{
    private const int LimiteCorpo = 256 * 1024;

    /// <summary>Handshake de verificação exigido pela Meta ao registrar o webhook.</summary>
    [HttpGet("whatsapp")]
    public IActionResult VerificarWhatsApp(
        [FromQuery(Name = "hub.mode")] string? modo,
        [FromQuery(Name = "hub.verify_token")] string? token,
        [FromQuery(Name = "hub.challenge")] string? desafio,
        [FromServices] IOptions<WhatsAppOpcoes> opcoes)
    {
        var esperado = opcoes.Value.VerifyToken;
        if (modo == "subscribe" && !string.IsNullOrEmpty(esperado) && token is not null
            && AssinaturaHmac.IguaisTempoConstante(token, esperado))
        {
            return Content(desafio ?? string.Empty, "text/plain");
        }

        return StatusCode(StatusCodes.Status403Forbidden);
    }

    [HttpPost("whatsapp")]
    [RequestSizeLimit(LimiteCorpo)]
    public async Task<IActionResult> ReceberWhatsApp([FromServices] IOptions<WhatsAppOpcoes> opcoes, [FromServices] FilaWhatsApp fila, CancellationToken ct)
    {
        if (!opcoes.Value.Habilitado)
        {
            return NotFound();
        }

        var corpo = await LerCorpoAsync(ct);
        if (!WebhookWhatsApp.AssinaturaValida(corpo, Request.Headers["X-Hub-Signature-256"], opcoes.Value.AppSecret))
        {
            logger.LogWarning("Webhook WhatsApp com assinatura inválida rejeitado.");
            return Unauthorized();
        }

        IReadOnlyList<MensagemRecebida> mensagens;
        try
        {
            mensagens = WebhookWhatsApp.ExtrairMensagens(corpo);
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            return BadRequest();
        }

        foreach (var m in mensagens)
        {
            if (!fila.Enfileirar(m))
            {
                logger.LogError("Fila do WhatsApp cheia; mensagem {MensagemId} descartada.", m.MensagemId);
            }
        }

        // 200 rápido: a Meta reenvia (e eventualmente desativa o webhook) se demorarmos.
        return Ok();
    }

    /// <summary>
    /// Eventos do Stripe. A conta só vira Ativo aqui — com assinatura válida e pagamento aprovado.
    /// </summary>
    [HttpPost("pagamentos")]
    [RequestSizeLimit(LimiteCorpo)]
    public async Task<IActionResult> ReceberPagamento(
        [FromServices] IOptions<PagamentoOpcoes> opcoes,
        [FromServices] AppDbContext db,
        [FromServices] TimeProvider relogio,
        CancellationToken ct)
    {
        var corpo = await LerCorpoAsync(ct);
        var agora = relogio.GetUtcNow();
        if (!VerificadorAssinaturaStripe.Valida(corpo, Request.Headers["Stripe-Signature"], opcoes.Value.WebhookSecret, agora, opcoes.Value.ToleranciaAssinaturaSegundos))
        {
            logger.LogWarning("Webhook de pagamento com assinatura inválida rejeitado.");
            return Unauthorized();
        }

        using var doc = JsonDocument.Parse(corpo);
        var raiz = doc.RootElement;
        var eventoId = raiz.GetProperty("id").GetString() ?? string.Empty;
        var tipo = raiz.GetProperty("type").GetString() ?? string.Empty;
        var objeto = raiz.GetProperty("data").GetProperty("object");

        db.WebhookEventos.Add(new WebhookEventoProcessado { Origem = "Pagamento", EventoId = eventoId, RecebidoEm = agora });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            return Ok(); // já processado
        }

        switch (tipo)
        {
            case "checkout.session.completed":
                if (Texto(objeto, "payment_status") is "paid" or "no_payment_required"
                    && Guid.TryParse(Texto(objeto, "client_reference_id"), out var vendedorId))
                {
                    var v = await db.Vendedores.SingleOrDefaultAsync(x => x.Id == vendedorId, ct);
                    if (v is not null)
                    {
                        v.StatusAssinatura = StatusAssinatura.Ativo;
                        v.GatewayCustomerId = Texto(objeto, "customer") ?? v.GatewayCustomerId;
                        await db.SaveChangesAsync(ct);
                        logger.LogInformation("Assinatura ativada para o vendedor {VendedorId}", v.Id);
                    }
                }

                break;

            case "invoice.paid":
                await AtualizarPorClienteAsync(db, Texto(objeto, "customer"), StatusAssinatura.Ativo, ct);
                break;

            case "invoice.payment_failed":
            case "customer.subscription.deleted":
                await AtualizarPorClienteAsync(db, Texto(objeto, "customer"), StatusAssinatura.Inadimplente, ct);
                break;
        }

        return Ok();
    }

    private static async Task AtualizarPorClienteAsync(AppDbContext db, string? customerId, StatusAssinatura status, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(customerId))
        {
            return;
        }

        await db.Vendedores.Where(v => v.GatewayCustomerId == customerId && !v.ContaDemonstracao)
            .ExecuteUpdateAsync(s => s.SetProperty(v => v.StatusAssinatura, status), ct);
    }

    private static string? Texto(JsonElement e, string prop) =>
        e.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>A assinatura HMAC é calculada sobre os bytes exatos recebidos — por isso lemos o corpo bruto.</summary>
    private async Task<string> LerCorpoAsync(CancellationToken ct)
    {
        using var leitor = new StreamReader(Request.Body, Encoding.UTF8);
        return await leitor.ReadToEndAsync(ct);
    }
}
