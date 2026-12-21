using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Microsoft.Extensions.Options;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Security;
using VendasIA.Api.Infrastructure.Tenancy;

namespace VendasIA.Api.Infrastructure.Persistence;

/// <summary>
/// Isolamento multi-tenant em três camadas:
/// 1. Global Query Filter por VendedorId em toda entidade <see cref="ITenantOwned"/> (leitura);
/// 2. <see cref="SaveChangesAsync(CancellationToken)"/> carimba e valida o VendedorId (escrita) — falha fechada;
/// 3. Chaves estrangeiras compostas (VendedorId, Id) no banco: uma venda não consegue apontar
///    para cliente/produto de outro vendedor nem se o código da aplicação errar.
/// </summary>
public sealed class AppDbContext(
    DbContextOptions<AppDbContext> options,
    IContextoTenant tenant,
    ICifradorCampos cifrador,
    TimeProvider relogio) : DbContext(options)
{
    public DbSet<Vendedor> Vendedores => Set<Vendedor>();
    public DbSet<TipoProduto> TiposProduto => Set<TipoProduto>();
    public DbSet<Produto> Produtos => Set<Produto>();
    public DbSet<Cliente> Clientes => Set<Cliente>();
    public DbSet<Venda> Vendas => Set<Venda>();
    public DbSet<SessaoConversaIA> SessoesConversaIA => Set<SessaoConversaIA>();
    public DbSet<Agendamento> Agendamentos => Set<Agendamento>();
    public DbSet<LogAuditoria> LogsAuditoria => Set<LogAuditoria>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<WebhookEventoProcessado> WebhookEventos => Set<WebhookEventoProcessado>();

    /// <summary>
    /// Lido pelos query filters a cada consulta (o EF parametriza membros do DbContext).
    /// Sem tenant definido, os filtros comparam com Guid.Empty e não retornam nada (falha fechada).
    /// </summary>
    public Guid TenantAtual => tenant.VendedorId ?? Guid.Empty;

    protected override void OnModelCreating(ModelBuilder mb)
    {
        var cifrado = new ValueConverter<string, string>(v => cifrador.Cifrar(v), v => cifrador.Decifrar(v));

        mb.Entity<Vendedor>(e =>
        {
            e.ToTable("vendedores");
            e.Property(x => x.Nome).HasMaxLength(150).IsRequired();
            e.Property(x => x.Email).HasMaxLength(254).IsRequired();
            e.HasIndex(x => x.Email).IsUnique();
            e.Property(x => x.SenhaHash).HasMaxLength(100).IsRequired();
            e.Property(x => x.TelefoneWhatsApp).HasMaxLength(15);
            e.HasIndex(x => x.TelefoneWhatsApp).IsUnique();
            e.Property(x => x.StatusAssinatura).HasConversion<string>().HasMaxLength(30);
            e.Property(x => x.Role).HasMaxLength(20);
            e.Property(x => x.PlanoCodigo).HasMaxLength(40);
            e.Property(x => x.GatewayCustomerId).HasMaxLength(100);
            e.HasIndex(x => x.GatewayCustomerId);
        });

        mb.Entity<TipoProduto>(e =>
        {
            e.ToTable("tipos_produto");
            e.HasAlternateKey(x => new { x.VendedorId, x.Id });
            e.Property(x => x.Nome).HasMaxLength(100).IsRequired();
            e.HasIndex(x => new { x.VendedorId, x.Nome }).IsUnique();
            e.HasOne<Vendedor>().WithMany().HasForeignKey(x => x.VendedorId).OnDelete(DeleteBehavior.Restrict);
        });

        mb.Entity<Produto>(e =>
        {
            e.ToTable("produtos");
            e.HasAlternateKey(x => new { x.VendedorId, x.Id });
            e.Property(x => x.Nome).HasMaxLength(150).IsRequired();
            e.Property(x => x.PrecoBase).HasPrecision(14, 2);
            e.Property(x => x.QuantidadeParcelas).HasColumnName("QuantidadeParcelas");
            e.HasIndex(x => new { x.VendedorId, x.TipoProdutoId, x.Nome }).IsUnique();
            e.HasOne(x => x.TipoProduto).WithMany(t => t.Produtos)
                .HasForeignKey(x => new { x.VendedorId, x.TipoProdutoId })
                .HasPrincipalKey(t => new { t.VendedorId, t.Id })
                .OnDelete(DeleteBehavior.Restrict);
        });

        mb.Entity<Cliente>(e =>
        {
            e.ToTable("clientes");
            e.HasAlternateKey(x => new { x.VendedorId, x.Id });
            e.Property(x => x.TipoPessoa).HasConversion<string>().HasMaxLength(2);
            e.Property(x => x.NomeOuRazaoSocial).HasMaxLength(200).IsRequired();
            e.Property(x => x.Documento).HasConversion(cifrado);
            e.Property(x => x.Telefone).HasConversion(cifrado);
            e.Property(x => x.Email).HasConversion(cifrado);
            e.Property(x => x.Endereco).HasConversion(cifrado);
            e.Property(x => x.Observacoes).HasConversion(cifrado);
            e.Property(x => x.DocumentoHash).HasMaxLength(64);
            e.Property(x => x.TelefoneHash).HasMaxLength(64);
            e.HasIndex(x => new { x.VendedorId, x.DocumentoHash });
            e.HasIndex(x => new { x.VendedorId, x.TelefoneHash });
            e.HasIndex(x => new { x.VendedorId, x.NomeOuRazaoSocial });
            e.HasOne<Vendedor>().WithMany().HasForeignKey(x => x.VendedorId).OnDelete(DeleteBehavior.Restrict);
        });

        mb.Entity<Venda>(e =>
        {
            e.ToTable("vendas");
            e.Property(x => x.ValorUnitarioCongelado).HasPrecision(14, 2);
            e.Property(x => x.ValorTotal).HasPrecision(14, 2);
            e.HasIndex(x => new { x.VendedorId, x.ClienteId, x.DataVenda });
            e.HasOne(x => x.Cliente).WithMany(c => c.Vendas)
                .HasForeignKey(x => new { x.VendedorId, x.ClienteId })
                .HasPrincipalKey(c => new { c.VendedorId, c.Id })
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Produto).WithMany()
                .HasForeignKey(x => new { x.VendedorId, x.ProdutoId })
                .HasPrincipalKey(p => new { p.VendedorId, p.Id })
                .OnDelete(DeleteBehavior.Restrict);
        });

        mb.Entity<SessaoConversaIA>(e =>
        {
            e.ToTable("sessoes_conversa_ia");
            e.Property(x => x.Canal).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.StatusFluxo).HasConversion<string>().HasMaxLength(30);
            e.Property(x => x.RascunhoJson).HasColumnType("jsonb");
            e.Property(x => x.CamposFaltantesJson).HasColumnType("jsonb");
            e.HasIndex(x => new { x.VendedorId, x.Canal, x.StatusFluxo });
            e.HasOne<Vendedor>().WithMany().HasForeignKey(x => x.VendedorId).OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<Agendamento>(e =>
        {
            e.ToTable("agendamentos");
            e.Property(x => x.Titulo).HasMaxLength(200).IsRequired();
            e.Property(x => x.Descricao).HasMaxLength(2000);
            e.Property(x => x.TipoAcao).HasConversion<string>().HasMaxLength(30);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(30);
            e.HasIndex(x => new { x.VendedorId, x.Quando, x.Status });
            e.HasOne<Vendedor>().WithMany().HasForeignKey(x => x.VendedorId).OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<LogAuditoria>(e =>
        {
            e.ToTable("logs_auditoria");
            e.Property(x => x.Entidade).HasMaxLength(60);
            e.Property(x => x.Acao).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Origem).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => new { x.VendedorId, x.Entidade, x.EntidadeId });
        });

        mb.Entity<RefreshToken>(e =>
        {
            e.ToTable("refresh_tokens");
            e.Property(x => x.TokenHash).HasMaxLength(64);
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasIndex(x => x.Familia);
            e.HasOne<Vendedor>().WithMany().HasForeignKey(x => x.VendedorId).OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<WebhookEventoProcessado>(e =>
        {
            e.ToTable("webhook_eventos");
            e.Property(x => x.Origem).HasMaxLength(30);
            e.Property(x => x.EventoId).HasMaxLength(200);
            e.HasIndex(x => new { x.Origem, x.EventoId }).IsUnique();
        });

        AplicarFiltrosTenant(mb);
    }

    private void AplicarFiltrosTenant(ModelBuilder mb)
    {
        foreach (var tipo in mb.Model.GetEntityTypes().Where(t => typeof(ITenantOwned).IsAssignableFrom(t.ClrType)))
        {
            // e => e.VendedorId == this.TenantAtual
            var p = Expression.Parameter(tipo.ClrType, "e");
            var corpo = Expression.Equal(
                Expression.Property(p, nameof(ITenantOwned.VendedorId)),
                Expression.Property(Expression.Constant(this), nameof(TenantAtual)));
            mb.Entity(tipo.ClrType).HasQueryFilter(Expression.Lambda(corpo, p));
        }
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        CarimbarTenantEAuditar();
        return base.SaveChangesAsync(cancellationToken);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        CarimbarTenantEAuditar();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    private void CarimbarTenantEAuditar()
    {
        var agora = relogio.GetUtcNow();
        var logs = new List<LogAuditoria>();

        foreach (var entrada in ChangeTracker.Entries<ITenantOwned>().ToList())
        {
            if (entrada.State is EntityState.Unchanged or EntityState.Detached)
            {
                continue;
            }

            var atual = tenant.VendedorId
                ?? throw new InvalidOperationException("Gravação de dado de tenant sem tenant definido.");

            if (entrada.State == EntityState.Added && entrada.Entity.VendedorId == Guid.Empty)
            {
                entrada.Entity.VendedorId = atual;
            }

            if (entrada.Entity.VendedorId != atual
                || (entrada.State == EntityState.Modified && entrada.Property(nameof(ITenantOwned.VendedorId)).IsModified))
            {
                throw new InvalidOperationException("Tentativa de gravar dado em outro tenant bloqueada.");
            }

            if (entrada.Entity is Cliente cliente)
            {
                if (entrada.State == EntityState.Added)
                {
                    cliente.CriadoEm = agora;
                }

                cliente.AtualizadoEm = agora;
            }

            if (entrada.Entity is IAuditavel auditavel)
            {
                logs.Add(new LogAuditoria
                {
                    VendedorId = atual,
                    Entidade = entrada.Metadata.ClrType.Name,
                    EntidadeId = auditavel.Id,
                    Acao = entrada.State switch
                    {
                        EntityState.Added => AcaoAuditoria.Criado,
                        EntityState.Deleted => AcaoAuditoria.Removido,
                        _ => AcaoAuditoria.Atualizado,
                    },
                    Origem = tenant.Origem,
                    DataHora = agora,
                });
            }
        }

        // Somente metadados (entidade, id, ação, origem) — nunca o conteúdo pessoal (LGPD: minimização).
        LogsAuditoria.AddRange(logs);
    }
}

/// <summary>Usado só pelo `dotnet ef` em tempo de design (gerar migrações). Chaves descartáveis.</summary>
public sealed class AppDbContextDesignFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql("Host=localhost;Database=design;Username=design;Password=design")
            .Options;
        var chave = Convert.ToBase64String(new byte[32]);
        var chave2 = Convert.ToBase64String(Enumerable.Repeat((byte)1, 32).ToArray());
        var cifrador = new CifradorCampos(Options.Create(new CriptografiaOpcoes { ChaveDados = chave, ChaveIndice = chave2 }));
        return new AppDbContext(options, new ContextoTenant(), cifrador, TimeProvider.System);
    }
}
