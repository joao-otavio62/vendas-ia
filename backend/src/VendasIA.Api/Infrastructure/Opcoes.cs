using System.ComponentModel.DataAnnotations;

namespace VendasIA.Api.Infrastructure;

// Todas as opções são validadas na inicialização (ValidateOnStart): se faltar um segredo
// obrigatório, a API falha ao subir em vez de rodar degradada em silêncio.

public sealed class JwtOpcoes
{
    public const string Secao = "Jwt";
    [Required] public string Emissor { get; set; } = "vendasia-api";
    [Required] public string Audiencia { get; set; } = "vendasia-web";

    /// <summary>Chave HMAC-SHA256 (mínimo 32 caracteres). Vem de variável de ambiente / cofre, nunca do repositório.</summary>
    [Required, MinLength(32)] public string Segredo { get; set; } = string.Empty;
    [Range(1, 60)] public int AccessTokenMinutos { get; set; } = 15;
    [Range(1, 60)] public int RefreshTokenDias { get; set; } = 7;
}

public sealed class CriptografiaOpcoes
{
    public const string Secao = "Criptografia";

    /// <summary>Chave AES-256 em Base64 (32 bytes) para cifrar dados pessoais de clientes.</summary>
    [Required] public string ChaveDados { get; set; } = string.Empty;

    /// <summary>Chave HMAC em Base64 (32 bytes) para o blind index de busca. Diferente da chave de dados.</summary>
    [Required] public string ChaveIndice { get; set; } = string.Empty;
}

public sealed class LlmOpcoes
{
    public const string Secao = "Llm";

    /// <summary>"OpenAI" (produção) ou "Heuristico" (extrator local por regex, para desenvolvimento sem chave).</summary>
    [Required] public string Provedor { get; set; } = "Heuristico";
    public string? ApiKey { get; set; }
    public string Modelo { get; set; } = "gpt-4o-mini";
    public string BaseUrl { get; set; } = "https://api.openai.com/v1/";
    [Range(1, 120)] public int TimeoutSegundos { get; set; } = 25;
    [Range(500, 60_000)] public int CooldownMs { get; set; } = 2500;
}

public sealed class WhatsAppOpcoes
{
    public const string Secao = "WhatsApp";
    public bool Habilitado { get; set; }
    public string? TokenAcesso { get; set; }
    public string? PhoneNumberId { get; set; }

    /// <summary>App Secret da Meta — chave do HMAC do header X-Hub-Signature-256.</summary>
    public string? AppSecret { get; set; }

    /// <summary>Token combinado com a Meta para o handshake GET de verificação do webhook.</summary>
    public string? VerifyToken { get; set; }
    public string GraphBaseUrl { get; set; } = "https://graph.facebook.com/v21.0/";
}

public sealed class PagamentoOpcoes
{
    public const string Secao = "Pagamentos";

    /// <summary>"Stripe" ou "Simulado" (somente Development — gera um link local, ativação só por webhook assinado).</summary>
    [Required] public string Provedor { get; set; } = "Simulado";
    public string? StripeSecretKey { get; set; }

    /// <summary>Segredo "whsec_..." do endpoint de webhook — chave do HMAC do header Stripe-Signature.</summary>
    [Required] public string WebhookSecret { get; set; } = string.Empty;
    [Required] public string UrlSucesso { get; set; } = "http://localhost:4200/assinatura/sucesso";
    [Required] public string UrlCancelamento { get; set; } = "http://localhost:4200/assinatura/cancelada";
    [Range(30, 3600)] public int ToleranciaAssinaturaSegundos { get; set; } = 300;
    public List<PlanoOpcoes> Planos { get; set; } = [];
}

public sealed class PlanoOpcoes
{
    public string Codigo { get; set; } = string.Empty;
    public string Nome { get; set; } = string.Empty;
    public decimal PrecoMensal { get; set; }
    public string Descricao { get; set; } = string.Empty;
    public List<string> Recursos { get; set; } = [];

    /// <summary>Id do preço no gateway (ex.: Stripe "price_..."). Não é segredo, mas não é exposto ao público.</summary>
    public string? GatewayPriceId { get; set; }
    public bool Destaque { get; set; }
}

public sealed class SeedOpcoes
{
    public const string Secao = "Seed";
    public string? AdminEmail { get; set; }
    public string? AdminSenha { get; set; }
    public string AdminNome { get; set; } = "Administrador";
}

public sealed class FusoOpcoes
{
    public const string Secao = "Negocio";

    /// <summary>Fuso usado para "mês vigente" e "ano vigente" nos cards financeiros.</summary>
    public string FusoHorario { get; set; } = "America/Sao_Paulo";
}
