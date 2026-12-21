using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Tenancy;
using VendasIA.Api.Infrastructure.WhatsApp;

namespace VendasIA.Api.Features.Agendamentos;

public sealed class NotificadorAgendamentos(
    IServiceScopeFactory escopos,
    IOptions<WhatsAppOpcoes> whatsappOpcoes,
    ILogger<NotificadorAgendamentos> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            await NotificarAsync(stoppingToken);
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    private async Task NotificarAsync(CancellationToken ct)
    {
        if (!whatsappOpcoes.Value.Habilitado)
        {
            return;
        }

        await using var escopo = escopos.CreateAsyncScope();
        var sp = escopo.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var relogio = sp.GetRequiredService<TimeProvider>();
        var whatsapp = sp.GetRequiredService<IClienteWhatsApp>();
        var agora = relogio.GetUtcNow();

        var vendedores = await db.Vendedores.AsNoTracking().ToListAsync(ct);
        foreach (var vendedor in vendedores)
        {
            if (string.IsNullOrWhiteSpace(vendedor.TelefoneWhatsApp))
            {
                continue;
            }

            sp.GetRequiredService<IContextoTenant>().Definir(vendedor.Id, OrigemRegistro.Sistema);
            db.ChangeTracker.Clear();
            var pendentes = await db.Agendamentos.AsNoTracking()
                .Where(a => a.Status == StatusAgendamento.Agendado && a.Quando <= agora && a.NotificadoEm == null)
                .OrderBy(a => a.Quando)
                .Take(100)
                .ToListAsync(ct);

            foreach (var agendamento in pendentes)
            {
                var tipo = agendamento.TipoAcao switch
                {
                    TipoAcaoAgendamento.Ligar => "Ligar",
                    TipoAcaoAgendamento.Visitar => "Visitar",
                    TipoAcaoAgendamento.EnviarProposta => "Enviar proposta",
                    TipoAcaoAgendamento.Outro => "Ação",
                    _ => "Lembrete",
                };
                var mensagem = $"⏰ {tipo}: {agendamento.Titulo}";
                if (!string.IsNullOrWhiteSpace(agendamento.Descricao))
                {
                    mensagem += $"\n{agendamento.Descricao}";
                }

                try
                {
                    await whatsapp.EnviarTextoAsync(vendedor.TelefoneWhatsApp, mensagem, ct);
                    db.ChangeTracker.Clear();
                    var persistido = await db.Agendamentos.SingleAsync(a => a.Id == agendamento.Id, ct);
                    persistido.NotificadoEm = agora;
                    await db.SaveChangesAsync(ct);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogError(ex, "Falha ao notificar agendamento {AgendamentoId}", agendamento.Id);
                }
            }
        }
    }
}
