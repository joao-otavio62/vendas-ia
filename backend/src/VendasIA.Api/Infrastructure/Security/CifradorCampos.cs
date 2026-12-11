using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace VendasIA.Api.Infrastructure.Security;

public interface ICifradorCampos
{
    string Cifrar(string textoPlano);
    string Decifrar(string textoCifrado);

    /// <summary>HMAC-SHA256 determinístico do valor já normalizado — permite busca exata sem decifrar.</summary>
    string IndiceCego(string valorNormalizado);
}

/// <summary>
/// AES-256-GCM (cifra autenticada) com nonce aleatório por valor. Formato armazenado:
/// <c>v1:base64(nonce[12] || tag[16] || ciphertext)</c>. O prefixo de versão permite rotação
/// de chave futura (decifrar com a antiga, recifrar com a nova) sem migração destrutiva.
/// </summary>
public sealed class CifradorCampos : ICifradorCampos
{
    private const string Prefixo = "v1:";
    private const int TamNonce = 12;
    private const int TamTag = 16;

    private readonly byte[] _chaveDados;
    private readonly byte[] _chaveIndice;

    public CifradorCampos(IOptions<CriptografiaOpcoes> opcoes)
    {
        _chaveDados = LerChave(opcoes.Value.ChaveDados, nameof(CriptografiaOpcoes.ChaveDados));
        _chaveIndice = LerChave(opcoes.Value.ChaveIndice, nameof(CriptografiaOpcoes.ChaveIndice));
        if (_chaveDados.AsSpan().SequenceEqual(_chaveIndice))
        {
            throw new InvalidOperationException("ChaveDados e ChaveIndice devem ser diferentes.");
        }
    }

    public string Cifrar(string textoPlano)
    {
        var plano = Encoding.UTF8.GetBytes(textoPlano);
        var saida = new byte[TamNonce + TamTag + plano.Length];
        var nonce = saida.AsSpan(0, TamNonce);
        var tag = saida.AsSpan(TamNonce, TamTag);
        var cifrado = saida.AsSpan(TamNonce + TamTag);

        RandomNumberGenerator.Fill(nonce);
        using var aes = new AesGcm(_chaveDados, TamTag);
        aes.Encrypt(nonce, plano, cifrado, tag);
        return Prefixo + Convert.ToBase64String(saida);
    }

    public string Decifrar(string textoCifrado)
    {
        if (!textoCifrado.StartsWith(Prefixo, StringComparison.Ordinal))
        {
            throw new CryptographicException("Formato de campo cifrado desconhecido.");
        }

        var dados = Convert.FromBase64String(textoCifrado[Prefixo.Length..]);
        if (dados.Length < TamNonce + TamTag)
        {
            throw new CryptographicException("Campo cifrado truncado.");
        }

        var plano = new byte[dados.Length - TamNonce - TamTag];
        using var aes = new AesGcm(_chaveDados, TamTag);
        aes.Decrypt(dados.AsSpan(0, TamNonce), dados.AsSpan(TamNonce + TamTag), dados.AsSpan(TamNonce, TamTag), plano);
        return Encoding.UTF8.GetString(plano);
    }

    public string IndiceCego(string valorNormalizado) =>
        Convert.ToHexString(HMACSHA256.HashData(_chaveIndice, Encoding.UTF8.GetBytes(valorNormalizado)));

    private static byte[] LerChave(string base64, string nome)
    {
        byte[] chave;
        try
        {
            chave = Convert.FromBase64String(base64);
        }
        catch (FormatException)
        {
            throw new InvalidOperationException($"Criptografia:{nome} deve estar em Base64.");
        }

        return chave.Length == 32
            ? chave
            : throw new InvalidOperationException($"Criptografia:{nome} deve ter 32 bytes (256 bits).");
    }
}

/// <summary>Comparação de assinaturas HMAC em tempo constante (evita timing attacks).</summary>
public static class AssinaturaHmac
{
    public static string Sha256Hex(string segredo, string conteudo) =>
        Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(segredo), Encoding.UTF8.GetBytes(conteudo))).ToLowerInvariant();

    public static bool IguaisTempoConstante(string a, string b) =>
        CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));

    public static string HashSha256(string valor) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(valor)));
}
