using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Api.Infrastructure.Persistence;

/// <summary>Esquema do banco + admin inicial. Roda uma vez na subida da API.</summary>
public static class Inicializacao
{
    public static async Task ExecutarAsync(WebApplication app)
    {
        await using var escopo = app.Services.CreateAsyncScope();
        var sp = escopo.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var logger = sp.GetRequiredService<ILoggerFactory>().CreateLogger("Inicializacao");

        if (db.Database.GetMigrations().Any())
        {
            await db.Database.MigrateAsync();
        }
        else if (app.Environment.IsDevelopment())
        {
            // Atalho de desenvolvimento enquanto a migração inicial não foi gerada/commitada
            // (scripts/gerar-migracao-inicial.sh). Em produção isto é proibido: falha abaixo.
            logger.LogWarning("Nenhuma migração encontrada — criando o esquema com EnsureCreated (somente Development).");
            await db.Database.EnsureCreatedAsync();
            // EnsureCreated não atualiza bancos de desenvolvimento já existentes. Adiciona a
            // coluna nullable sem inventar parcelas para produtos legados; é idempotente.
            await db.Database.ExecuteSqlRawAsync(
                """ALTER TABLE IF EXISTS public.produtos ADD COLUMN IF NOT EXISTS "QuantidadeParcelas" integer NULL;""");
        }
        else
        {
            throw new InvalidOperationException("Nenhuma migração EF Core encontrada. Gere e commite a migração inicial antes de subir em produção.");
        }

        var seed = sp.GetRequiredService<IOptions<SeedOpcoes>>().Value;
        if (string.IsNullOrWhiteSpace(seed.AdminEmail) || string.IsNullOrWhiteSpace(seed.AdminSenha))
        {
            return;
        }

        var email = seed.AdminEmail.Trim().ToLowerInvariant();
        if (await db.Vendedores.AnyAsync(v => v.Role == Roles.Admin || v.Email == email))
        {
            return;
        }

        if (seed.AdminSenha.Length < 12)
        {
            throw new InvalidOperationException("Seed:AdminSenha deve ter pelo menos 12 caracteres.");
        }

        db.Vendedores.Add(new Vendedor
        {
            Nome = seed.AdminNome,
            Email = email,
            SenhaHash = sp.GetRequiredService<IHashSenha>().Gerar(seed.AdminSenha),
            Role = Roles.Admin,
            StatusAssinatura = StatusAssinatura.Ativo,
            PlanoCodigo = "admin",
            CriadoEm = sp.GetRequiredService<TimeProvider>().GetUtcNow(),
        });
        await db.SaveChangesAsync();
        logger.LogInformation("Administrador inicial criado.");
    }
}
