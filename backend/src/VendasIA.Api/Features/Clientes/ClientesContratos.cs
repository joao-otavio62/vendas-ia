using FluentValidation;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;

namespace VendasIA.Api.Features.Clientes;

public sealed record ClienteEntrada(
    TipoPessoa TipoPessoa,
    string NomeOuRazaoSocial,
    string? Documento,
    string? Telefone,
    string? Email,
    string? Endereco,
    string? Observacoes);

public sealed record ClienteResumo(
    Guid Id,
    string NomeOuRazaoSocial,
    TipoPessoa TipoPessoa,
    string? DocumentoMascarado,
    string? Telefone,
    DateTimeOffset CriadoEm,
    IReadOnlyList<string> CategoriasCompradas);

public sealed record ClienteDetalhe(
    Guid Id,
    TipoPessoa TipoPessoa,
    string NomeOuRazaoSocial,
    string? Documento,
    string? Telefone,
    string? Email,
    string? Endereco,
    string? Observacoes,
    DateTimeOffset CriadoEm,
    DateTimeOffset AtualizadoEm);

public sealed record ResumoFinanceiro(decimal TotalSemana, decimal TotalMes, decimal TotalAno, int QuantidadeCompras, DateTimeOffset? UltimaCompraEm);

public sealed record CompraHistorico(
    Guid VendaId,
    DateTimeOffset DataVenda,
    string Produto,
    string TipoProduto,
    int Quantidade,
    decimal ValorUnitario,
    decimal ValorTotal);

/// <summary>
/// Regras do cliente — compartilhadas pelo formulário manual e pelo motor de IA (RNF03).
/// Exige nome, tipo de pessoa e ao menos um identificador de contato (telefone ou documento).
/// </summary>
public sealed class ClienteEntradaValidador : AbstractValidator<ClienteEntrada>
{
    public ClienteEntradaValidador()
    {
        RuleFor(x => x.TipoPessoa).IsInEnum().WithName("Tipo de pessoa");
        RuleFor(x => x.NomeOuRazaoSocial).NotEmpty().MaximumLength(200).WithName("Nome ou razão social");

        RuleFor(x => x)
            .Must(x => !string.IsNullOrWhiteSpace(x.Telefone) || !string.IsNullOrWhiteSpace(x.Documento))
            .WithName("Telefone")
            .WithMessage("Informe ao menos o telefone ou o CPF/CNPJ.");

        RuleFor(x => x.Documento)
            .Must((x, doc) => DocumentoUtil.DocumentoValido(x.TipoPessoa, doc))
            .When(x => !string.IsNullOrWhiteSpace(x.Documento))
            .WithName("CPF/CNPJ")
            .WithMessage(x => x.TipoPessoa == TipoPessoa.PF ? "CPF inválido." : "CNPJ inválido.");

        RuleFor(x => x.Telefone)
            .Must(t => TelefoneUtil.Normalizar(t) is not null)
            .When(x => !string.IsNullOrWhiteSpace(x.Telefone))
            .WithMessage("Telefone inválido. Use DDD + número.");

        RuleFor(x => x.Email).EmailAddress().MaximumLength(254).When(x => !string.IsNullOrWhiteSpace(x.Email)).WithName("E-mail");
        RuleFor(x => x.Endereco).MaximumLength(300).WithName("Endereço");
        RuleFor(x => x.Observacoes).MaximumLength(1000).WithName("Observações");
    }
}
