using Microsoft.EntityFrameworkCore;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Llm;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Tenancy;
using VendasIA.Api.Infrastructure.WhatsApp;

namespace VendasIA.Api.Features.Ia;

/// <summary>
/// Consome a fila do webhook do WhatsApp. Cada mensagem roda num escopo DI próprio, com o
/// tenant definido SOMENTE depois de identificar o vendedor pelo TelefoneWhatsApp cadastrado.
/// </summary>
public sealed class ProcessadorWhatsApp(FilaWhatsApp fila, IServiceScopeFactory escopos, ILogger<ProcessadorWhatsApp> logger) : BackgroundService
{
    private static readonly HashSet<string> Confirmar = ["1", "confirmar", "confirmo", "sim", "ok"];
    private static readonly HashSet<string> Editar = ["2", "editar", "corrigir"];
    private static readonly HashSet<string> Cancelar = ["3", "cancelar", "cancela"];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var m in fila.LerTodasAsync(stoppingToken))
        {
            try
            {
                await using var escopo = escopos.CreateAsyncScope();
                await ProcessarAsync(escopo.ServiceProvider, m, stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Uma mensagem com problema não pode derrubar o consumidor da fila.
                logger.LogError(ex, "Falha ao processar mensagem WhatsApp {MensagemId}", m.MensagemId);
            }
        }
    }

    internal static async Task ProcessarAsync(IServiceProvider sp, MensagemRecebida m, CancellationToken ct)
    {
        var db = sp.GetRequiredService<AppDbContext>();
        var whatsapp = sp.GetRequiredService<IClienteWhatsApp>();
        var relogio = sp.GetRequiredService<TimeProvider>();

        // Idempotência: a Meta pode reentregar a mesma mensagem.
        db.WebhookEventos.Add(new WebhookEventoProcessado { Origem = "WhatsApp", EventoId = m.MensagemId, RecebidoEm = relogio.GetUtcNow() });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            return;
        }

        var variantes = TelefoneUtil.VariantesBrasil(m.De);
        var vendedor = variantes.Count == 0
            ? null
            : await db.Vendedores.AsNoTracking().FirstOrDefaultAsync(v => v.TelefoneWhatsApp != null && variantes.Contains(v.TelefoneWhatsApp), ct);

        if (vendedor is null)
        {
            await whatsapp.EnviarTextoAsync(m.De,
                "Olá! Este número ainda não está vinculado a uma conta. Acesse a plataforma, abra *Minha conta* e cadastre este WhatsApp para começar a registrar vendas por aqui.", ct);
            return;
        }

        if (vendedor.StatusAssinatura != StatusAssinatura.Ativo)
        {
            await whatsapp.EnviarTextoAsync(m.De, "Sua assinatura não está ativa. Regularize o pagamento na plataforma para continuar.", ct);
            return;
        }

        if (!string.Equals(vendedor.PlanoCodigo, "profissional", StringComparison.OrdinalIgnoreCase))
        {
            await whatsapp.EnviarTextoAsync(m.De, "O assistente pelo WhatsApp está disponível apenas no plano Profissional.", ct);
            return;
        }

        if (string.IsNullOrWhiteSpace(m.Texto))
        {
            await whatsapp.EnviarTextoAsync(m.De, "Por enquanto entendo apenas mensagens de texto. Pode digitar os dados do cliente e da venda?", ct);
            return;
        }

        sp.GetRequiredService<IContextoTenant>().Definir(vendedor.Id, OrigemRegistro.IA_WhatsApp);
        var conversa = sp.GetRequiredService<ServicoConversa>();

        string resposta;
        try
        {
            var comando = TextoUtil.Normalizar(m.Texto).Trim('*', '.', '!', ' ');
            var ativa = await conversa.ObterSessaoAtivaAsync(CanalConversa.WhatsApp, ct);

            if (ativa is not null && Cancelar.Contains(comando))
            {
                resposta = (await conversa.CancelarAsync(ativa.SessaoId, ct)).Mensagem;
            }
            else if (ativa?.Status == StatusFluxo.AguardandoConfirmacao && Confirmar.Contains(comando))
            {
                resposta = (await conversa.ConfirmarAsync(ativa.SessaoId, ct)).Mensagem;
            }
            else if (ativa?.Status == StatusFluxo.AguardandoConfirmacao && Editar.Contains(comando))
            {
                resposta = (await conversa.EditarAsync(ativa.SessaoId, ct)).Mensagem;
            }
            else
            {
                resposta = (await conversa.ProcessarMensagemAsync(CanalConversa.WhatsApp, ativa?.SessaoId, m.Texto, ct)).Mensagem;
            }
        }
        catch (CooldownAtivo c)
        {
            resposta = $"⏳ {c.Titulo} {c.Detalhe}";
        }
        catch (ErroValidacao v)
        {
            resposta = "Não consegui salvar:\n" + string.Join("\n", v.Erros.SelectMany(e => e.Value).Select(e => "• " + e));
        }
        catch (ErroNegocio n)
        {
            resposta = $"{n.Titulo} {n.Detalhe}".Trim();
        }

        await whatsapp.EnviarTextoAsync(m.De, resposta, ct);
    }
}
