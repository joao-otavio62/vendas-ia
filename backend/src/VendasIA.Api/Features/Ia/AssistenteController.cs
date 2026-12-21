using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Persistence;

namespace VendasIA.Api.Features.Ia;

public sealed record PerguntaAssistente(string Texto);
public sealed record RespostaAssistente(string Mensagem, Guid? AgendamentoId = null);

[ApiController]
[Route("api/v1/ia")]
public sealed class AssistenteController(AppDbContext db, TimeProvider relogio, IOptions<FusoOpcoes> fuso) : ControllerBase
{
    [HttpPost("assistente")]
    public async Task<RespostaAssistente> Perguntar(PerguntaAssistente entrada, CancellationToken ct)
    {
        var texto = entrada.Texto?.Trim() ?? string.Empty;
        if (texto.Length == 0) return new RespostaAssistente("Digite sua pergunta ou o agendamento que deseja criar.");

        if (Regex.IsMatch(texto, @"\b(agende|agendar|marque|marcar)\b", RegexOptions.IgnoreCase))
        {
            return await CriarAgendamentoAsync(texto, ct);
        }

        var clientes = await db.Clientes.AsNoTracking().OrderBy(c => c.NomeOuRazaoSocial).Take(500).ToListAsync(ct);
        var vendas = await db.Vendas.AsNoTracking().ToListAsync(ct);

        if (Regex.IsMatch(texto, @"\b(cliente|clientes)\b", RegexOptions.IgnoreCase))
        {
            var nome = clientes.FirstOrDefault(c => texto.Contains(c.NomeOuRazaoSocial, StringComparison.OrdinalIgnoreCase));
            if (nome is not null)
            {
                var compras = vendas.Where(v => v.ClienteId == nome.Id).ToList();
                var total = compras.Sum(v => v.ValorTotal);
                var ultima = compras.MaxBy(v => v.DataVenda)?.DataVenda;
                return new RespostaAssistente($"{nome.NomeOuRazaoSocial}: {compras.Count} compra(s), total de {total:C}, " +
                    (ultima is null ? "sem compras registradas." : $"última compra em {ultima:dd/MM/yyyy}."));
            }

            var principais = vendas.GroupBy(v => v.ClienteId)
                .Select(g => new { ClienteId = g.Key, Total = g.Sum(v => v.ValorTotal) })
                .OrderByDescending(x => x.Total).Take(5)
                .ToList();
            var nomes = principais.Select(p => clientes.FirstOrDefault(c => c.Id == p.ClienteId)?.NomeOuRazaoSocial)
                .Where(n => n is not null).ToList();
            return new RespostaAssistente(clientes.Count == 0
                ? "Você ainda não possui clientes cadastrados."
                : $"Você possui {clientes.Count} cliente(s). Clientes com maior movimentação: {string.Join(", ", nomes)}.");
        }

        if (Regex.IsMatch(texto, @"\b(sugest|suger|estratég|estrateg|abord|vender|vendas)\b", RegexOptions.IgnoreCase))
        {
            var totalMes = vendas.Where(v => v.DataVenda >= relogio.GetUtcNow().AddDays(-30)).Sum(v => v.ValorTotal);
            return new RespostaAssistente($"Sugestão inicial: revise os clientes sem compra recente, priorize os 5 com maior histórico e prepare uma abordagem personalizada. " +
                $"Nos últimos 30 dias foram registradas {vendas.Count(v => v.DataVenda >= relogio.GetUtcNow().AddDays(-30))} venda(s), totalizando {totalMes:C}. " +
                "Posso ajudar a definir a próxima ação se você informar o objetivo e o cliente.");
        }

        return new RespostaAssistente("Posso resumir clientes e vendas, sugerir próximos passos e criar agendamentos. " +
            "Exemplos: \"como está o cliente Maria?\", \"quais clientes devo abordar?\" ou \"agende ligar para João amanhã às 14:30\".");
    }

    private async Task<RespostaAssistente> CriarAgendamentoAsync(string texto, CancellationToken ct)
    {
        var agoraUtc = relogio.GetUtcNow();
        var zona = TimeZoneInfo.FindSystemTimeZoneById(fuso.Value.FusoHorario);
        var agoraLocalSemOffset = TimeZoneInfo.ConvertTime(agoraUtc, zona);
        var agora = agoraLocalSemOffset;
        DateTimeOffset? quando = null;
        var hora = Regex.Match(texto, @"(?:a?s\s*)?(?<hora>[01]?\d|2[0-3]):(?<min>[0-5]\d)", RegexOptions.IgnoreCase);

        var data = Regex.Match(texto, @"(?<dia>\d{1,2})[/-](?<mes>\d{1,2})(?:[/-](?<ano>\d{2,4}))?");
        if (data.Success)
        {
            var dia = int.Parse(data.Groups["dia"].Value);
            var mes = int.Parse(data.Groups["mes"].Value);
            var ano = data.Groups["ano"].Success
                ? int.Parse(data.Groups["ano"].Value.Length == 2 ? $"20{data.Groups["ano"].Value}" : data.Groups["ano"].Value)
                : agoraLocalSemOffset.Year;
            var hh = hora.Success ? int.Parse(hora.Groups["hora"].Value) : 9;
            var mm = hora.Success ? int.Parse(hora.Groups["min"].Value) : 0;
            whenFromParts(out quando, ano, mes, dia, hh, mm, zona);
        }
        else if (Regex.IsMatch(texto, @"\bamanhã\b", RegexOptions.IgnoreCase))
        {
            var amanha = agoraLocalSemOffset.AddDays(1);
            var hh = hora.Success ? int.Parse(hora.Groups["hora"].Value) : 9;
            var mm = hora.Success ? int.Parse(hora.Groups["min"].Value) : 0;
            whenFromParts(out quando, amanha.Year, amanha.Month, amanha.Day, hh, mm, zona);
        }
        else if (Regex.IsMatch(texto, @"\bhoje\b", RegexOptions.IgnoreCase))
        {
            var hh = hora.Success ? int.Parse(hora.Groups["hora"].Value) : agoraLocalSemOffset.Hour;
            var mm = hora.Success ? int.Parse(hora.Groups["min"].Value) : agoraLocalSemOffset.Minute;
            whenFromParts(out quando, agoraLocalSemOffset.Year, agoraLocalSemOffset.Month, agoraLocalSemOffset.Day, hh, mm, zona);
        }

        if (quando is null)
        {
            return new RespostaAssistente("Não consegui identificar a data/hora. Use por exemplo: \"agende ligar para João amanhã às 14:30\".");
        }
        if (quando <= agoraUtc)
        {
            return new RespostaAssistente("O horário informado já passou. Informe uma data e hora futuras.");
        }

        var tipo = Regex.IsMatch(texto, @"\b(ligar|ligação|ligacao)\b", RegexOptions.IgnoreCase) ? TipoAcaoAgendamento.Ligar
            : Regex.IsMatch(texto, @"\b(visitar|visita)\b", RegexOptions.IgnoreCase) ? TipoAcaoAgendamento.Visitar
            : Regex.IsMatch(texto, @"\b(proposta|enviar proposta)\b", RegexOptions.IgnoreCase) ? TipoAcaoAgendamento.EnviarProposta
            : TipoAcaoAgendamento.Lembrete;

        var titulo = Regex.Replace(texto, @"^(agende|agendar|marque|marcar)\s*", "", RegexOptions.IgnoreCase);
        titulo = Regex.Replace(titulo, @"\b(?:de\s+)?(?:amanhã|hoje)\b", "", RegexOptions.IgnoreCase);
        titulo = Regex.Replace(titulo, @"\b(?:às|as)\s*\d{1,2}:\d{2}", "", RegexOptions.IgnoreCase);
        titulo = Regex.Replace(titulo, @"\d{1,2}:\d{2}", "", RegexOptions.IgnoreCase);
        titulo = Regex.Replace(titulo, @"\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?", "", RegexOptions.IgnoreCase);
        titulo = Regex.Replace(titulo, @"\s+", " ").Trim(' ', '-', ',', '.');
        if (titulo.Length == 0) titulo = "Ação agendada";

        var agendamento = new Agendamento
        {
            Titulo = titulo.Length > 200 ? titulo[..200] : titulo,
            TipoAcao = tipo,
            Quando = quando.Value,
            CriadoEm = agoraUtc,
        };
        db.Agendamentos.Add(agendamento);
        await db.SaveChangesAsync(ct);
        var horarioLocal = TimeZoneInfo.ConvertTime(quando.Value, zona);
        return new RespostaAssistente($"Agendamento criado para {horarioLocal:dd/MM/yyyy 'às' HH:mm}: {agendamento.Titulo}.", agendamento.Id);
    }

    private static void whenFromParts(out DateTimeOffset? resultado, int ano, int mes, int dia, int hora, int minuto, TimeZoneInfo zona)
    {
        try
        {
            var local = new DateTime(ano, mes, dia, hora, minuto, 0);
            resultado = new DateTimeOffset(local, zona.GetUtcOffset(local)).ToUniversalTime();
        }
        catch (ArgumentOutOfRangeException) { resultado = null; }
    }
}
