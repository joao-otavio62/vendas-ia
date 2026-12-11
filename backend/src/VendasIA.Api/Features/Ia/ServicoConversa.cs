using System.Globalization;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Features.Clientes;
using VendasIA.Api.Features.Vendas;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Llm;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Tenancy;

namespace VendasIA.Api.Features.Ia;

public sealed record RespostaConversa(
    Guid SessaoId,
    StatusFluxo Status,
    IReadOnlyList<string> CamposFaltantes,
    RascunhoCadastro Rascunho,
    string Mensagem,
    Guid? ClienteId = null,
    Guid? VendaId = null);

/// <summary>
/// Cooldown de 2,5 s POR VENDEDOR (não global), lido de SessaoConversaIA.UltimaRequisicaoEm.
/// A linha do vendedor é travada (SELECT ... FOR UPDATE) durante a checagem para que duas
/// requisições simultâneas — inclusive de canais diferentes (Web e WhatsApp) — não passem juntas.
/// </summary>
public sealed class GuardaCooldown(AppDbContext db, TimeProvider relogio, IOptions<LlmOpcoes> opcoes)
{
    public async Task RegistrarOuBloquearAsync(SessaoConversaIA sessao, CancellationToken ct)
    {
        var intervalo = TimeSpan.FromMilliseconds(opcoes.Value.CooldownMs);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM vendedores WHERE \"Id\" = {sessao.VendedorId} FOR UPDATE", ct);

        var agora = relogio.GetUtcNow();
        var ultima = await db.SessoesConversaIA.MaxAsync(s => s.UltimaRequisicaoEm, ct);
        if (ultima is { } u && agora - u < intervalo)
        {
            var esperar = (int)Math.Ceiling((intervalo - (agora - u)).TotalMilliseconds);
            throw new CooldownAtivo(esperar);
        }

        sessao.UltimaRequisicaoEm = agora;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
}

/// <summary>
/// Máquina de estados do cadastro assistido (RF04):
/// 1. Extração (LLM → JSON estrito) → 2. Validação de obrigatórios → 3. Cobrança dos faltantes
/// (status Coletando) → 4. Resumo + confirmação explícita (AguardandoConfirmacao).
/// Cliente + Venda só são gravados em <see cref="ConfirmarAsync"/>.
/// </summary>
public sealed class ServicoConversa(
    AppDbContext db,
    IContextoTenant tenant,
    IExtratorLlm extrator,
    GuardaCooldown cooldown,
    ServicoClientes clientes,
    ServicoVendas vendas,
    TimeProvider relogio)
{
    public const int TamanhoMaximoMensagem = 2000;
    private static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    public async Task<RespostaConversa?> ObterSessaoAtivaAsync(CanalConversa canal, CancellationToken ct)
    {
        var sessao = await BuscarAtivaAsync(canal, ct);
        if (sessao is null)
        {
            return null;
        }

        var r = Ler(sessao);
        var faltam = JsonSerializer.Deserialize<List<string>>(sessao.CamposFaltantesJson) ?? [];
        return new RespostaConversa(sessao.Id, sessao.StatusFluxo, faltam, r, MensagemPara(sessao.StatusFluxo, r, faltam, sessao.Canal));
    }

    public async Task<RespostaConversa> ProcessarMensagemAsync(CanalConversa canal, Guid? sessaoId, string texto, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(texto) || texto.Length > TamanhoMaximoMensagem)
        {
            throw new ErroValidacao(new Dictionary<string, string[]> { ["Texto"] = [$"Envie uma mensagem entre 1 e {TamanhoMaximoMensagem} caracteres."] });
        }

        var sessao = sessaoId is { } id
            ? await db.SessoesConversaIA.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new NaoEncontrado("Sessão")
            : await BuscarAtivaAsync(canal, ct);

        if (sessao is null || sessao.StatusFluxo is StatusFluxo.Concluido or StatusFluxo.Cancelado)
        {
            sessao = new SessaoConversaIA { Canal = canal, CriadaEm = relogio.GetUtcNow() };
            db.SessoesConversaIA.Add(sessao);
            await db.SaveChangesAsync(ct);
        }

        // Só chamadas que acionam a IA passam pelo cooldown (confirmar/editar/cancelar não).
        await cooldown.RegistrarOuBloquearAsync(sessao, ct);

        var catalogo = await CarregarCatalogoAsync(ct);
        var extracao = await extrator.ExtrairAsync(
            texto,
            catalogo.Select(c => new ItemCatalogoPrompt(c.TipoProdutoNome, c.ProdutoNome)).ToList(),
            ct);

        var r = Ler(sessao);
        r.Mesclar(extracao);
        ResolvedorCatalogo.Resolver(r, catalogo);
        var faltam = VerificadorCampos.Faltantes(r, catalogo);

        // Mensagem livre durante a confirmação = correção → volta para coleta e reavalia.
        sessao.StatusFluxo = faltam.Count == 0 ? StatusFluxo.AguardandoConfirmacao : StatusFluxo.Coletando;
        Gravar(sessao, r, faltam);
        await db.SaveChangesAsync(ct);

        return new RespostaConversa(sessao.Id, sessao.StatusFluxo, faltam, r, MensagemPara(sessao.StatusFluxo, r, faltam, canal));
    }

    public async Task<RespostaConversa> ConfirmarAsync(Guid sessaoId, CancellationToken ct)
    {
        var sessao = await ObterAsync(sessaoId, ct);
        if (sessao.StatusFluxo != StatusFluxo.AguardandoConfirmacao)
        {
            throw new Conflito("Esta conversa não está aguardando confirmação.");
        }

        var r = Ler(sessao);
        var catalogo = await CarregarCatalogoAsync(ct);
        var faltam = VerificadorCampos.Faltantes(r, catalogo);
        var entrada = r.ParaClienteEntrada();
        if (faltam.Count > 0 || entrada is null)
        {
            // O catálogo pode ter mudado desde o resumo (produto inativado).
            sessao.StatusFluxo = StatusFluxo.Coletando;
            Gravar(sessao, r, faltam);
            await db.SaveChangesAsync(ct);
            return new RespostaConversa(sessao.Id, sessao.StatusFluxo, faltam, r, MensagemPara(sessao.StatusFluxo, r, faltam, sessao.Canal));
        }

        tenant.DefinirOrigem(sessao.Canal == CanalConversa.WhatsApp ? OrigemRegistro.IA_WhatsApp : OrigemRegistro.IA_Web);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var cliente = await clientes.LocalizarExistenteAsync(entrada, ct);
        var clienteNovo = cliente is null;
        if (cliente is null)
        {
            cliente = await clientes.MontarNovoAsync(entrada, ct);
            db.Clientes.Add(cliente);
        }

        var venda = await vendas.MontarAsync(
            cliente.Id,
            new VendaItemEntrada(r.TipoProdutoId!.Value, r.ProdutoId!.Value, r.Quantidade!.Value, r.ValorUnitario),
            ct);
        db.Vendas.Add(venda);

        sessao.StatusFluxo = StatusFluxo.Concluido;
        Gravar(sessao, r, []);

        // xmin (concorrência otimista) garante que uma segunda confirmação simultânea falhe com 409.
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var msg = clienteNovo
            ? $"✅ Cadastro concluído! Cliente {cliente.NomeOuRazaoSocial} criado e venda de {Moeda(venda.ValorTotal)} registrada."
            : $"✅ Venda de {Moeda(venda.ValorTotal)} registrada para o cliente já existente {cliente.NomeOuRazaoSocial}.";
        return new RespostaConversa(sessao.Id, sessao.StatusFluxo, [], r, msg, cliente.Id, venda.Id);
    }

    public async Task<RespostaConversa> EditarAsync(Guid sessaoId, CancellationToken ct)
    {
        var sessao = await ObterAsync(sessaoId, ct);
        if (sessao.StatusFluxo != StatusFluxo.AguardandoConfirmacao)
        {
            throw new Conflito("Esta conversa não está aguardando confirmação.");
        }

        sessao.StatusFluxo = StatusFluxo.Coletando;
        await db.SaveChangesAsync(ct);
        return new RespostaConversa(sessao.Id, sessao.StatusFluxo, [], Ler(sessao),
            "Certo! Envie as correções (ex.: \"o telefone é 11 98888-7777\" ou \"quantidade 3\").");
    }

    public async Task<RespostaConversa> CancelarAsync(Guid sessaoId, CancellationToken ct)
    {
        var sessao = await ObterAsync(sessaoId, ct);
        if (sessao.StatusFluxo is StatusFluxo.Concluido or StatusFluxo.Cancelado)
        {
            throw new Conflito("Esta conversa já foi encerrada.");
        }

        sessao.StatusFluxo = StatusFluxo.Cancelado;
        await db.SaveChangesAsync(ct);
        return new RespostaConversa(sessao.Id, sessao.StatusFluxo, [], Ler(sessao), "Cadastro cancelado. Nada foi gravado. Quando quiser, é só mandar uma nova mensagem.");
    }

    internal static string MensagemPara(StatusFluxo status, RascunhoCadastro r, IReadOnlyList<string> faltam, CanalConversa canal)
    {
        switch (status)
        {
            case StatusFluxo.Coletando:
                var sb = new StringBuilder("Quase lá! Ainda preciso de:\n");
                foreach (var f in faltam)
                {
                    sb.Append("• ").Append(f).Append('\n');
                }

                return sb.ToString().TrimEnd();

            case StatusFluxo.AguardandoConfirmacao:
                var unit = r.ValorUnitario ?? r.PrecoCatalogo ?? 0m;
                var q = r.Quantidade ?? 0;
                var resumo = new StringBuilder("Confira os dados antes de salvar:\n")
                    .Append($"👤 {r.NomeOuRazaoSocial} ({r.TipoPessoa?.ToUpperInvariant()})\n");
                if (!string.IsNullOrWhiteSpace(r.Documento))
                {
                    resumo.Append($"🪪 {r.Documento}\n");
                }

                if (!string.IsNullOrWhiteSpace(r.Telefone))
                {
                    resumo.Append($"📞 {r.Telefone}\n");
                }

                if (!string.IsNullOrWhiteSpace(r.Email))
                {
                    resumo.Append($"✉️ {r.Email}\n");
                }

                if (!string.IsNullOrWhiteSpace(r.Endereco))
                {
                    resumo.Append($"📍 {r.Endereco}\n");
                }

                resumo.Append($"📦 {r.TipoProdutoNome} › {r.ProdutoNome}\n")
                      .Append($"🧮 {q} × {Moeda(unit)} = {Moeda(unit * q)}");

                if (canal == CanalConversa.WhatsApp)
                {
                    resumo.Append("\n\nResponda *1* para CONFIRMAR, *2* para EDITAR ou *3* para CANCELAR.");
                }

                return resumo.ToString();

            case StatusFluxo.Concluido:
                return "Cadastro concluído.";
            default:
                return "Cadastro cancelado.";
        }
    }

    private async Task<SessaoConversaIA?> BuscarAtivaAsync(CanalConversa canal, CancellationToken ct) =>
        await db.SessoesConversaIA
            .Where(s => s.Canal == canal && (s.StatusFluxo == StatusFluxo.Coletando || s.StatusFluxo == StatusFluxo.AguardandoConfirmacao))
            .OrderByDescending(s => s.CriadaEm)
            .FirstOrDefaultAsync(ct);

    private async Task<SessaoConversaIA> ObterAsync(Guid id, CancellationToken ct) =>
        await db.SessoesConversaIA.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new NaoEncontrado("Sessão");

    private async Task<IReadOnlyList<ItemCatalogo>> CarregarCatalogoAsync(CancellationToken ct) =>
        await db.Produtos.AsNoTracking()
            .Where(p => p.Ativo && p.TipoProduto!.Ativo)
            .Select(p => new ItemCatalogo(p.TipoProdutoId, p.TipoProduto!.Nome, p.Id, p.Nome, p.PrecoBase))
            .ToListAsync(ct);

    private static RascunhoCadastro Ler(SessaoConversaIA s) =>
        JsonSerializer.Deserialize<RascunhoCadastro>(s.RascunhoJson) ?? new RascunhoCadastro();

    private static void Gravar(SessaoConversaIA s, RascunhoCadastro r, IReadOnlyList<string> faltam)
    {
        s.RascunhoJson = JsonSerializer.Serialize(r);
        s.CamposFaltantesJson = JsonSerializer.Serialize(faltam);
    }

    private static string Moeda(decimal v) => v.ToString("C", PtBr);
}
