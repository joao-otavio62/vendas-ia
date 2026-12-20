using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Features.Clientes;
using VendasIA.Api.Infrastructure.Llm;

namespace VendasIA.Api.Features.Ia;

/// <summary>Memória curta do cadastro assistido (serializado em SessaoConversaIA.RascunhoJson).</summary>
public sealed class RascunhoCadastro
{
    public string? TipoPessoa { get; set; }
    public string? NomeOuRazaoSocial { get; set; }
    public string? Documento { get; set; }
    public string? Telefone { get; set; }
    public string? Email { get; set; }
    public string? Endereco { get; set; }
    public string? Observacoes { get; set; }

    /// <summary>Texto como o vendedor/IA escreveu — mantido para mensagens de erro claras.</summary>
    public string? TipoProdutoTexto { get; set; }
    public string? ProdutoTexto { get; set; }
    public int? Quantidade { get; set; }
    public decimal? ValorUnitario { get; set; }

    /// <summary>Resolvidos deterministicamente contra o catálogo do vendedor (nunca vindos da IA).</summary>
    public Guid? TipoProdutoId { get; set; }
    public string? TipoProdutoNome { get; set; }
    public Guid? ProdutoId { get; set; }
    public string? ProdutoNome { get; set; }
    public decimal? PrecoCatalogo { get; set; }

    /// <summary>Mescla uma nova extração e remove telefone antigo se ele era apenas parte do documento.</summary>
    public void Mesclar(ExtracaoIA e)
    {
        if (Valor(e.Telefone) is null && TelefoneDerivadoDoDocumento(Telefone, Documento))
        {
            Telefone = null;
        }

        TipoPessoa = Valor(e.TipoPessoa) ?? TipoPessoa;
        NomeOuRazaoSocial = Valor(e.NomeOuRazaoSocial) ?? NomeOuRazaoSocial;
        Documento = Valor(e.Documento) ?? Documento;
        Telefone = Valor(e.Telefone) ?? Telefone;
        Email = Valor(e.Email) ?? Email;
        Endereco = Valor(e.Endereco) ?? Endereco;
        Observacoes = Valor(e.Observacoes) ?? Observacoes;
        Quantidade = e.Quantidade is > 0 ? e.Quantidade : Quantidade;
        ValorUnitario = e.ValorUnitario is > 0 ? e.ValorUnitario : ValorUnitario;

        var novoTipo = Valor(e.TipoProduto);
        var novoProduto = Valor(e.Produto);
        if (novoTipo is not null)
        {
            TipoProdutoTexto = novoTipo;
        }

        if (novoProduto is not null)
        {
            ProdutoTexto = novoProduto;
        }

        // Mudou o texto do produto/tipo → a resolução anterior deixa de valer.
        if (novoTipo is not null || novoProduto is not null)
        {
            TipoProdutoId = null;
            TipoProdutoNome = null;
            ProdutoId = null;
            ProdutoNome = null;
            PrecoCatalogo = null;
        }
    }

    public ClienteEntrada? ParaClienteEntrada() =>
        TentarTipoPessoa(TipoPessoa, out var tp) && !string.IsNullOrWhiteSpace(NomeOuRazaoSocial)
            ? new ClienteEntrada(tp, NomeOuRazaoSocial, Documento, Telefone, Email, Endereco, Observacoes)
            : null;

    /// <summary>Aceita só "PF"/"PJ" (Enum.TryParse sozinho aceitaria "0", "1"...).</summary>
    public static bool TentarTipoPessoa(string? valor, out Domain.TipoPessoa tipo)
    {
        switch (valor?.Trim().ToUpperInvariant())
        {
            case "PF":
                tipo = Domain.TipoPessoa.PF;
                return true;
            case "PJ":
                tipo = Domain.TipoPessoa.PJ;
                return true;
            default:
                tipo = default;
                return false;
        }
    }

    private static string? Valor(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static bool TelefoneDerivadoDoDocumento(string? telefone, string? documento)
    {
        var telefoneDigitos = DocumentoUtil.SomenteDigitos(telefone);
        var documentoDigitos = DocumentoUtil.SomenteDigitos(documento);
        return telefoneDigitos.Length is 10 or 11
            && documentoDigitos.Length is 11 or 14
            && telefoneDigitos.Length < documentoDigitos.Length
            && documentoDigitos.Contains(telefoneDigitos, StringComparison.Ordinal);
    }
}

public sealed record ItemCatalogo(Guid TipoProdutoId, string TipoProdutoNome, Guid ProdutoId, string ProdutoNome, decimal PrecoBase);

/// <summary>
/// Liga o texto do produto ao catálogo do vendedor sem a IA tocar no banco: comparação
/// normalizada (sem acento, minúsculas). Ambiguidade nunca é resolvida "no chute".
/// </summary>
public static class ResolvedorCatalogo
{
    public static void Resolver(RascunhoCadastro r, IReadOnlyList<ItemCatalogo> catalogo)
    {
        if (r.ProdutoId is not null || string.IsNullOrWhiteSpace(r.ProdutoTexto))
        {
            if (r.TipoProdutoId is null && !string.IsNullOrWhiteSpace(r.TipoProdutoTexto))
            {
                var tipo = catalogo.Where(c => TextoUtil.Normalizar(c.TipoProdutoNome) == TextoUtil.Normalizar(r.TipoProdutoTexto))
                    .Select(c => (c.TipoProdutoId, c.TipoProdutoNome)).Distinct().ToList();
                if (tipo.Count == 1)
                {
                    (r.TipoProdutoId, r.TipoProdutoNome) = tipo[0];
                }
            }

            return;
        }

        var alvo = TextoUtil.Normalizar(r.ProdutoTexto);
        var candidatos = catalogo.Where(c => TextoUtil.Normalizar(c.ProdutoNome) == alvo).ToList();
        if (candidatos.Count == 0)
        {
            // Aceita correspondência parcial somente se for única ("camiseta" → "Camiseta Básica P").
            candidatos = catalogo.Where(c => TextoUtil.Normalizar(c.ProdutoNome).Contains(alvo, StringComparison.Ordinal)).ToList();
        }

        if (!string.IsNullOrWhiteSpace(r.TipoProdutoTexto))
        {
            var tipoAlvo = TextoUtil.Normalizar(r.TipoProdutoTexto);
            var filtrados = candidatos.Where(c => TextoUtil.Normalizar(c.TipoProdutoNome) == tipoAlvo).ToList();
            if (filtrados.Count > 0)
            {
                candidatos = filtrados;
            }
        }

        if (candidatos.Count != 1)
        {
            return;
        }

        var item = candidatos[0];
        r.ProdutoId = item.ProdutoId;
        r.ProdutoNome = item.ProdutoNome;
        r.TipoProdutoId = item.TipoProdutoId;
        r.TipoProdutoNome = item.TipoProdutoNome;
        r.PrecoCatalogo = item.PrecoBase;
    }
}

/// <summary>Etapa 2 da máquina de estados: lista exatamente o que ainda falta. Lógica pura.</summary>
public static class VerificadorCampos
{
    public static IReadOnlyList<string> Faltantes(RascunhoCadastro r, IReadOnlyList<ItemCatalogo> catalogo)
    {
        var faltam = new List<string>();

        if (string.IsNullOrWhiteSpace(r.NomeOuRazaoSocial))
        {
            faltam.Add("Nome ou razão social do cliente");
        }

        var tipoOk = RascunhoCadastro.TentarTipoPessoa(r.TipoPessoa, out var tp);
        if (!tipoOk)
        {
            faltam.Add("Tipo de pessoa (PF ou PJ)");
        }

        var temTelefone = TelefoneUtil.Normalizar(r.Telefone) is not null;
        var temDocumento = !string.IsNullOrWhiteSpace(r.Documento);
        if (!temTelefone && !temDocumento)
        {
            faltam.Add("Telefone ou CPF/CNPJ do cliente");
        }
        else if (!string.IsNullOrWhiteSpace(r.Telefone) && !temTelefone)
        {
            faltam.Add("Telefone válido (DDD + número)");
        }

        if (temDocumento && tipoOk && !DocumentoUtil.DocumentoValido(tp, r.Documento))
        {
            faltam.Add(tp == TipoPessoa.PF ? "CPF válido" : "CNPJ válido");
        }

        if (r.ProdutoId is null)
        {
            if (string.IsNullOrWhiteSpace(r.ProdutoTexto))
            {
                faltam.Add(r.TipoProdutoId is null ? "Tipo de produto" : "Produto");
                if (r.TipoProdutoId is null)
                {
                    faltam.Add("Produto");
                }
            }
            else
            {
                var sugestoes = catalogo.Count == 0
                    ? "cadastre produtos no catálogo primeiro"
                    : "opções: " + string.Join(", ", catalogo.Where(c => r.TipoProdutoId == null || c.TipoProdutoId == r.TipoProdutoId).Select(c => c.ProdutoNome).Distinct().Take(8));
                faltam.Add($"Produto do catálogo (\"{r.ProdutoTexto}\" não foi encontrado ou é ambíguo — {sugestoes})");
            }
        }

        if (r.Quantidade is null or <= 0)
        {
            faltam.Add("Quantidade de unidades vendidas (ex.: 1 carta/cota)");
        }

        return faltam;
    }
}
