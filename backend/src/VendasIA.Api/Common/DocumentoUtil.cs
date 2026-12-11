using VendasIA.Api.Domain;

namespace VendasIA.Api.Common;

/// <summary>Validação e normalização de CPF/CNPJ (dígitos verificadores) — lógica pura e testável.</summary>
public static class DocumentoUtil
{
    public static string SomenteDigitos(string? valor) =>
        valor is null ? string.Empty : new string(valor.Where(char.IsAsciiDigit).ToArray());

    public static bool CpfValido(string? valor)
    {
        var d = SomenteDigitos(valor);
        if (d.Length != 11 || d.Distinct().Count() == 1)
        {
            return false;
        }

        return DigitoVerificador(d[..9], [10, 9, 8, 7, 6, 5, 4, 3, 2]) == d[9] - '0'
            && DigitoVerificador(d[..10], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) == d[10] - '0';
    }

    public static bool CnpjValido(string? valor)
    {
        var d = SomenteDigitos(valor);
        if (d.Length != 14 || d.Distinct().Count() == 1)
        {
            return false;
        }

        return DigitoVerificador(d[..12], [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) == d[12] - '0'
            && DigitoVerificador(d[..13], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) == d[13] - '0';
    }

    /// <summary>Valida o documento conforme o tipo de pessoa (PF → CPF, PJ → CNPJ).</summary>
    public static bool DocumentoValido(TipoPessoa tipo, string? valor) =>
        tipo == TipoPessoa.PF ? CpfValido(valor) : CnpjValido(valor);

    /// <summary>Mascara o documento para listagens (exibe só o miolo).</summary>
    public static string? Mascarar(string? documento)
    {
        var d = SomenteDigitos(documento);
        return d.Length switch
        {
            11 => $"***.{d.Substring(3, 3)}.{d.Substring(6, 3)}-**",
            14 => $"**.{d.Substring(2, 3)}.{d.Substring(5, 3)}/****-**",
            0 => null,
            _ => "***",
        };
    }

    private static int DigitoVerificador(string baseDigitos, int[] pesos)
    {
        var soma = 0;
        for (var i = 0; i < pesos.Length; i++)
        {
            soma += (baseDigitos[i] - '0') * pesos[i];
        }

        var resto = soma % 11;
        return resto < 2 ? 0 : 11 - resto;
    }
}
