namespace VendasIA.Api.Features.Clientes;

public sealed record Periodos(DateTimeOffset InicioSemana, DateTimeOffset InicioMes, DateTimeOffset InicioAno, DateTimeOffset Fim);

/// <summary>
/// Calcula os inícios dos períodos dos cards financeiros — lógica pura e testável.
/// Semana = últimos 7 dias corridos; Mês e Ano = vigentes no fuso do negócio (America/Sao_Paulo),
/// para que uma venda às 22h do dia 31 (01h UTC do dia seguinte) conte no mês certo.
/// </summary>
public static class PeriodosFinanceiros
{
    public static Periodos Calcular(DateTimeOffset agoraUtc, TimeZoneInfo fuso)
    {
        var local = TimeZoneInfo.ConvertTime(agoraUtc, fuso);

        DateTimeOffset InicioLocal(int ano, int mes, int dia)
        {
            var dt = new DateTime(ano, mes, dia, 0, 0, 0, DateTimeKind.Unspecified);
            return new DateTimeOffset(dt, fuso.GetUtcOffset(dt)).ToUniversalTime();
        }

        return new Periodos(
            InicioSemana: agoraUtc.AddDays(-7),
            InicioMes: InicioLocal(local.Year, local.Month, 1),
            InicioAno: InicioLocal(local.Year, 1, 1),
            Fim: agoraUtc);
    }
}
