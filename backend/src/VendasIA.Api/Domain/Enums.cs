namespace VendasIA.Api.Domain;

public enum StatusAssinatura
{
    PendentePagamento = 0,
    Ativo = 1,
    Inadimplente = 2,
}

public enum TipoPessoa
{
    PF = 0,
    PJ = 1,
}

public enum CanalConversa
{
    Web = 0,
    WhatsApp = 1,
}

public enum StatusFluxo
{
    Coletando = 0,
    AguardandoConfirmacao = 1,
    Concluido = 2,
    Cancelado = 3,
}

public enum OrigemRegistro
{
    WebManual = 0,
    IA_Web = 1,
    IA_WhatsApp = 2,
    Sistema = 3,
}

public enum AcaoAuditoria
{
    Criado = 0,
    Atualizado = 1,
    Removido = 2,
}

public enum TipoAcaoAgendamento
{
    Lembrete = 0,
    Ligar = 1,
    Visitar = 2,
    EnviarProposta = 3,
    Outro = 4,
}

public enum StatusAgendamento
{
    Agendado = 0,
    Concluido = 1,
    Cancelado = 2,
}

/// <summary>Papéis de autorização. Strings porque viajam como claim "role" no JWT.</summary>
public static class Roles
{
    public const string Admin = "Admin";
    public const string Vendedor = "Vendedor";
}
