using VendasIA.Api.Domain;

namespace VendasIA.Api.Infrastructure.Tenancy;

/// <summary>
/// Tenant da requisição atual (escopo por requisição). Em requisições HTTP autenticadas é
/// preenchido a partir do claim "sub" do JWT pelo <see cref="MiddlewareTenant"/>. No
/// processamento do WhatsApp (sem JWT) é preenchido explicitamente após identificar o
/// vendedor pelo telefone. Nunca é preenchido a partir de dados enviados pelo cliente.
/// </summary>
public interface IContextoTenant
{
    Guid? VendedorId { get; }
    OrigemRegistro Origem { get; }
    void Definir(Guid vendedorId, OrigemRegistro origem);
    void DefinirOrigem(OrigemRegistro origem);
}

public sealed class ContextoTenant : IContextoTenant
{
    public Guid? VendedorId { get; private set; }
    public OrigemRegistro Origem { get; private set; } = OrigemRegistro.WebManual;

    public void Definir(Guid vendedorId, OrigemRegistro origem)
    {
        if (VendedorId is not null && VendedorId != vendedorId)
        {
            // Trocar de tenant no meio de um escopo é sempre bug — falha fechada.
            throw new InvalidOperationException("O tenant desta requisição já foi definido.");
        }

        VendedorId = vendedorId;
        Origem = origem;
    }

    public void DefinirOrigem(OrigemRegistro origem) => Origem = origem;
}

public sealed class MiddlewareTenant(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext ctx, IContextoTenant tenant)
    {
        if (ctx.User.Identity?.IsAuthenticated == true
            && Guid.TryParse(ctx.User.FindFirst("sub")?.Value, out var id))
        {
            tenant.Definir(id, OrigemRegistro.WebManual);
        }

        return next(ctx);
    }
}
