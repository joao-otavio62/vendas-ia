using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using Microsoft.Extensions.Options;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Api.Infrastructure.WhatsApp;

public sealed record MensagemRecebida(string MensagemId, string De, string Tipo, string? Texto);

public interface IClienteWhatsApp
{
    Task EnviarTextoAsync(string para, string texto, CancellationToken ct);
}

/// <summary>Envio de mensagens de texto pela WhatsApp Cloud API (Graph API da Meta).</summary>
public sealed class ClienteWhatsAppCloud(HttpClient http, IOptions<WhatsAppOpcoes> opcoes, ILogger<ClienteWhatsAppCloud> logger) : IClienteWhatsApp
{
    public async Task EnviarTextoAsync(string para, string texto, CancellationToken ct)
    {
        var o = opcoes.Value;
        if (!o.Habilitado || string.IsNullOrWhiteSpace(o.TokenAcesso) || string.IsNullOrWhiteSpace(o.PhoneNumberId))
        {
            logger.LogInformation("WhatsApp desabilitado; resposta não enviada.");
            return;
        }

        var corpo = new JsonObject
        {
            ["messaging_product"] = "whatsapp",
            ["to"] = para,
            ["type"] = "text",
            ["text"] = new JsonObject { ["preview_url"] = false, ["body"] = texto.Length > 4000 ? texto[..4000] : texto },
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, $"{o.PhoneNumberId}/messages")
        {
            Content = new StringContent(corpo.ToJsonString(), Encoding.UTF8, "application/json"),
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", o.TokenAcesso);

        using var resp = await http.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            logger.LogWarning("Falha ao enviar mensagem WhatsApp: HTTP {Status}", (int)resp.StatusCode);
        }
    }
}

/// <summary>
/// Fila em memória entre o webhook (que precisa responder 200 rápido para a Meta) e o
/// processamento (LLM pode levar segundos).
/// TODO(Tier 2): trocar por fila durável (ex.: tabela outbox ou Redis Streams). Hoje, se o
/// processo cair com mensagens na fila, elas se perdem — a Meta não reenvia porque já recebeu 200.
/// </summary>
public sealed class FilaWhatsApp
{
    private readonly Channel<MensagemRecebida> _canal =
        Channel.CreateBounded<MensagemRecebida>(new BoundedChannelOptions(1000) { FullMode = BoundedChannelFullMode.DropWrite });

    public bool Enfileirar(MensagemRecebida m) => _canal.Writer.TryWrite(m);

    public IAsyncEnumerable<MensagemRecebida> LerTodasAsync(CancellationToken ct) => _canal.Reader.ReadAllAsync(ct);
}

public static class WebhookWhatsApp
{
    /// <summary>Valida <c>X-Hub-Signature-256: sha256=&lt;hex&gt;</c> = HMAC-SHA256(AppSecret, corpo bruto).</summary>
    public static bool AssinaturaValida(string corpoBruto, string? header, string? appSecret)
    {
        if (string.IsNullOrWhiteSpace(header) || string.IsNullOrWhiteSpace(appSecret)
            || !header.StartsWith("sha256=", StringComparison.Ordinal))
        {
            return false;
        }

        var esperada = AssinaturaHmac.Sha256Hex(appSecret, corpoBruto);
        return AssinaturaHmac.IguaisTempoConstante(header["sha256=".Length..].ToLowerInvariant(), esperada);
    }

    /// <summary>Extrai as mensagens do payload <c>entry[].changes[].value.messages[]</c>. Ignora status de entrega.</summary>
    public static IReadOnlyList<MensagemRecebida> ExtrairMensagens(string corpoBruto)
    {
        var lista = new List<MensagemRecebida>();
        using var doc = JsonDocument.Parse(corpoBruto);
        if (!doc.RootElement.TryGetProperty("entry", out var entradas))
        {
            return lista;
        }

        foreach (var entrada in entradas.EnumerateArray())
        {
            if (!entrada.TryGetProperty("changes", out var mudancas))
            {
                continue;
            }

            foreach (var mudanca in mudancas.EnumerateArray())
            {
                if (!mudanca.TryGetProperty("value", out var valor) || !valor.TryGetProperty("messages", out var msgs))
                {
                    continue;
                }

                foreach (var m in msgs.EnumerateArray())
                {
                    var id = m.GetProperty("id").GetString();
                    var de = m.GetProperty("from").GetString();
                    var tipo = m.GetProperty("type").GetString() ?? "desconhecido";
                    string? texto = tipo switch
                    {
                        "text" => m.GetProperty("text").GetProperty("body").GetString(),
                        "button" => m.TryGetProperty("button", out var b) ? b.GetProperty("text").GetString() : null,
                        _ => null,
                    };

                    if (id is not null && de is not null)
                    {
                        lista.Add(new MensagemRecebida(id, de, tipo, texto));
                    }
                }
            }
        }

        return lista;
    }
}
