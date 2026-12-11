namespace VendasIA.Api.Common;

/// <summary>Normalização de telefones brasileiros para dígitos E.164 sem "+".</summary>
public static class TelefoneUtil
{
    /// <summary>
    /// "(11) 99999-8888" → "5511999998888". Números com 10 ou 11 dígitos recebem o DDI 55.
    /// Retorna null se o resultado não tiver entre 12 e 13 dígitos.
    /// </summary>
    public static string? Normalizar(string? valor)
    {
        var d = DocumentoUtil.SomenteDigitos(valor);
        if (d.Length is 10 or 11)
        {
            d = "55" + d;
        }

        return d.Length is 12 or 13 ? d : null;
    }

    /// <summary>
    /// A WhatsApp Cloud API às vezes entrega o wa_id de celulares brasileiros SEM o nono dígito
    /// (55 + DDD + 8 dígitos). Para identificar o vendedor de forma confiável, consultamos as
    /// duas variantes.
    /// </summary>
    public static IReadOnlyList<string> VariantesBrasil(string? waId)
    {
        var n = Normalizar(waId);
        if (n is null)
        {
            return [];
        }

        if (!n.StartsWith("55", StringComparison.Ordinal))
        {
            return [n];
        }

        // 13 dígitos: 55 + DDD(2) + 9 + 8 dígitos → variante sem o 9.
        if (n.Length == 13 && n[4] == '9')
        {
            return [n, n[..4] + n[5..]];
        }

        // 12 dígitos: 55 + DDD(2) + 8 dígitos → variante com o 9.
        if (n.Length == 12)
        {
            return [n, n[..4] + "9" + n[4..]];
        }

        return [n];
    }
}
