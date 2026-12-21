using System.ComponentModel.DataAnnotations;

namespace VendasIA.Api.Domain;

/// <summary>
/// Marca toda entidade de negócio pertencente a um tenant. O <c>AppDbContext</c> aplica
/// automaticamente um Global Query Filter por <see cref="VendedorId"/> em todos os tipos que
/// implementam esta interface, e preenche/valida o campo ao salvar.
/// </summary>
public interface ITenantOwned
{
    Guid VendedorId { get; set; }
}

/// <summary>Entidades cujas criações/alterações geram <see cref="LogAuditoria"/>.</summary>
public interface IAuditavel
{
    Guid Id { get; }
}

/// <summary>O tenant. Não é filtrado por query filter: é a própria raiz do isolamento.</summary>
public sealed class Vendedor
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Nome { get; set; }
    public required string Email { get; set; }
    public required string SenhaHash { get; set; }

    /// <summary>Somente dígitos, formato E.164 sem "+" (ex.: 5511999998888). Único no sistema.</summary>
    public string? TelefoneWhatsApp { get; set; }

    public StatusAssinatura StatusAssinatura { get; set; } = StatusAssinatura.PendentePagamento;
    public string Role { get; set; } = Roles.Vendedor;
    public string? PlanoCodigo { get; set; }

    /// <summary>Id do cliente no gateway (ex.: Stripe "cus_..."). Usado para eventos de cobrança recorrente.</summary>
    public string? GatewayCustomerId { get; set; }

    /// <summary>Conta criada pela aba de Cadastro Teste (Admin), sem transação real.</summary>
    public bool ContaDemonstracao { get; set; }

    public DateTimeOffset CriadoEm { get; set; }
}

public sealed class TipoProduto : ITenantOwned, IAuditavel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public required string Nome { get; set; }
    public bool Ativo { get; set; } = true;
    public List<Produto> Produtos { get; set; } = [];
}

public sealed class Produto : ITenantOwned, IAuditavel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public Guid TipoProdutoId { get; set; }
    public TipoProduto? TipoProduto { get; set; }
    public required string Nome { get; set; }
    public decimal PrecoBase { get; set; }
    /// <summary>Null somente para produtos criados antes da inclusão deste dado no catálogo.</summary>
    public int? QuantidadeParcelas { get; set; }
    public bool Ativo { get; set; } = true;
}

/// <summary>
/// Dados pessoais/comerciais. Documento, Telefone, Email, Endereco e Observacoes são cifrados
/// em repouso (AES-GCM). Para permitir busca exata por CPF/CNPJ e telefone sem decifrar a
/// tabela inteira, guardamos um "blind index" (HMAC-SHA256 do valor normalizado).
/// </summary>
public sealed class Cliente : ITenantOwned, IAuditavel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public TipoPessoa TipoPessoa { get; set; }
    public required string NomeOuRazaoSocial { get; set; }

    public string? Documento { get; set; }
    public string? DocumentoHash { get; set; }
    public string? Telefone { get; set; }
    public string? TelefoneHash { get; set; }
    public string? Email { get; set; }
    public string? Endereco { get; set; }
    public string? Observacoes { get; set; }

    public DateTimeOffset CriadoEm { get; set; }
    public DateTimeOffset AtualizadoEm { get; set; }

    public List<Venda> Vendas { get; set; } = [];
}

public sealed class Venda : ITenantOwned, IAuditavel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public Guid ClienteId { get; set; }
    public Cliente? Cliente { get; set; }
    public Guid ProdutoId { get; set; }
    public Produto? Produto { get; set; }
    public int Quantidade { get; set; }

    /// <summary>Preço congelado no momento da venda — relatórios futuros não mudam se o catálogo mudar.</summary>
    public decimal ValorUnitarioCongelado { get; set; }
    public decimal ValorTotal { get; set; }
    public DateTimeOffset DataVenda { get; set; }
}

public sealed class SessaoConversaIA : ITenantOwned
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public CanalConversa Canal { get; set; }
    public string RascunhoJson { get; set; } = "{}";
    public string CamposFaltantesJson { get; set; } = "[]";
    public StatusFluxo StatusFluxo { get; set; } = StatusFluxo.Coletando;
    public DateTimeOffset? UltimaRequisicaoEm { get; set; }
    public DateTimeOffset CriadaEm { get; set; }

    /// <summary>Concorrência otimista (mapeado para a coluna de sistema xmin do PostgreSQL).
    /// Impede que duas confirmações simultâneas gravem a mesma venda duas vezes.</summary>
    [Timestamp]
    public uint Versao { get; set; }
}

public sealed class Agendamento : ITenantOwned, IAuditavel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public Guid? ClienteId { get; set; }
    public required string Titulo { get; set; }
    public string? Descricao { get; set; }
    public TipoAcaoAgendamento TipoAcao { get; set; } = TipoAcaoAgendamento.Lembrete;
    public DateTimeOffset Quando { get; set; }
    public StatusAgendamento Status { get; set; } = StatusAgendamento.Agendado;
    public DateTimeOffset? NotificadoEm { get; set; }
    public DateTimeOffset CriadoEm { get; set; }
}

public sealed class LogAuditoria : ITenantOwned
{
    public long Id { get; set; }
    public Guid VendedorId { get; set; }
    public required string Entidade { get; set; }
    public Guid EntidadeId { get; set; }
    public AcaoAuditoria Acao { get; set; }
    public OrigemRegistro Origem { get; set; }
    public DateTimeOffset DataHora { get; set; }
}

/// <summary>Refresh token persistido apenas como hash SHA-256. Rotacionado a cada uso;
/// reutilização de um token já rotacionado revoga toda a família (detecção de roubo).</summary>
public sealed class RefreshToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VendedorId { get; set; }
    public required string TokenHash { get; set; }
    public Guid Familia { get; set; }
    public DateTimeOffset CriadoEm { get; set; }
    public DateTimeOffset ExpiraEm { get; set; }
    public DateTimeOffset? RevogadoEm { get; set; }
    public Guid? SubstituidoPor { get; set; }
}

/// <summary>Idempotência de webhooks: (Origem, EventoId) único. Entregas repetidas são ignoradas.</summary>
public sealed class WebhookEventoProcessado
{
    public long Id { get; set; }
    public required string Origem { get; set; }
    public required string EventoId { get; set; }
    public DateTimeOffset RecebidoEm { get; set; }
}
