using System.Text;
using System.Threading.RateLimiting;
using FluentValidation;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using VendasIA.Api.Common;
using VendasIA.Api.Domain;
using VendasIA.Api.Features.Clientes;
using VendasIA.Api.Features.Ia;
using VendasIA.Api.Features.Vendas;
using VendasIA.Api.Infrastructure;
using VendasIA.Api.Infrastructure.Llm;
using VendasIA.Api.Infrastructure.Payments;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Security;
using VendasIA.Api.Infrastructure.Tenancy;
using VendasIA.Api.Infrastructure.WhatsApp;

var builder = WebApplication.CreateBuilder(args);
var cfg = builder.Configuration;
var dev = builder.Environment.IsDevelopment();

// ---------- Logs estruturados (JSON, uma linha por evento) ----------
builder.Logging.ClearProviders();
builder.Logging.AddJsonConsole(o =>
{
    o.IncludeScopes = true;
    o.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ ";
    o.UseUtcTimestamp = true;
});

// ---------- Opções validadas na inicialização ----------
builder.Services.AddOptions<JwtOpcoes>().Bind(cfg.GetSection(JwtOpcoes.Secao)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<CriptografiaOpcoes>().Bind(cfg.GetSection(CriptografiaOpcoes.Secao)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<LlmOpcoes>().Bind(cfg.GetSection(LlmOpcoes.Secao)).ValidateDataAnnotations()
    .Validate(o => o.Provedor != "OpenAI" || !string.IsNullOrWhiteSpace(o.ApiKey), "Llm:ApiKey é obrigatório com o provedor OpenAI.")
    .ValidateOnStart();
builder.Services.AddOptions<PagamentoOpcoes>().Bind(cfg.GetSection(PagamentoOpcoes.Secao)).ValidateDataAnnotations()
    .Validate(o => o.Provedor != "Stripe" || !string.IsNullOrWhiteSpace(o.StripeSecretKey), "Pagamentos:StripeSecretKey é obrigatório com o provedor Stripe.")
    .Validate(o => dev || o.Provedor != "Simulado", "O gateway Simulado só é permitido em Development.")
    .ValidateOnStart();
builder.Services.AddOptions<WhatsAppOpcoes>().Bind(cfg.GetSection(WhatsAppOpcoes.Secao))
    .Validate(o => !o.Habilitado || (!string.IsNullOrWhiteSpace(o.AppSecret) && !string.IsNullOrWhiteSpace(o.VerifyToken)
        && !string.IsNullOrWhiteSpace(o.TokenAcesso) && !string.IsNullOrWhiteSpace(o.PhoneNumberId)),
        "WhatsApp habilitado exige AppSecret, VerifyToken, TokenAcesso e PhoneNumberId.")
    .ValidateOnStart();
builder.Services.Configure<SeedOpcoes>(cfg.GetSection(SeedOpcoes.Secao));
builder.Services.Configure<FusoOpcoes>(cfg.GetSection(FusoOpcoes.Secao));

// ---------- Infraestrutura ----------
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ICifradorCampos, CifradorCampos>();
builder.Services.AddSingleton<IHashSenha, HashSenhaBCrypt>();
builder.Services.AddScoped<IContextoTenant, ContextoTenant>();
builder.Services.AddDbContext<AppDbContext>(o =>
    // Sem EnableRetryOnFailure de propósito: essa estratégia proíbe transações iniciadas
    // manualmente, que o cooldown (SELECT ... FOR UPDATE) e a confirmação da IA usam.
    o.UseNpgsql(cfg.GetConnectionString("Postgres") ?? throw new InvalidOperationException("ConnectionStrings:Postgres ausente.")));

builder.Services.AddScoped<IServicoTokens, ServicoTokens>();
builder.Services.AddScoped<ServicoClientes>();
builder.Services.AddScoped<ServicoVendas>();
builder.Services.AddScoped<ServicoConversa>();
builder.Services.AddScoped<GuardaCooldown>();
builder.Services.AddValidatorsFromAssemblyContaining<Program>(ServiceLifetime.Singleton);

// Provedores escolhidos na resolução (não na montagem do builder) para que configuração de
// testes/ambiente aplicada tardiamente seja respeitada.
// LLM
builder.Services.AddHttpClient<ExtratorOpenAI>((sp, c) =>
{
    var o = sp.GetRequiredService<IOptions<LlmOpcoes>>().Value;
    c.BaseAddress = new Uri(o.BaseUrl);
    c.Timeout = TimeSpan.FromSeconds(o.TimeoutSegundos);
});
builder.Services.AddSingleton<ExtratorHeuristico>();
builder.Services.AddScoped<IExtratorLlm>(sp =>
    sp.GetRequiredService<IOptions<LlmOpcoes>>().Value.Provedor == "OpenAI"
        ? sp.GetRequiredService<ExtratorOpenAI>()
        : sp.GetRequiredService<ExtratorHeuristico>());

// Pagamentos
builder.Services.AddHttpClient<GatewayStripe>(c => c.Timeout = TimeSpan.FromSeconds(15));
builder.Services.AddSingleton<GatewaySimulado>();
builder.Services.AddScoped<IGatewayPagamento>(sp =>
    sp.GetRequiredService<IOptions<PagamentoOpcoes>>().Value.Provedor == "Stripe"
        ? sp.GetRequiredService<GatewayStripe>()
        : sp.GetRequiredService<GatewaySimulado>());

// WhatsApp
builder.Services.AddSingleton<FilaWhatsApp>();
builder.Services.AddHttpClient<IClienteWhatsApp, ClienteWhatsAppCloud>((sp, c) =>
{
    c.BaseAddress = new Uri(sp.GetRequiredService<IOptions<WhatsAppOpcoes>>().Value.GraphBaseUrl);
    c.Timeout = TimeSpan.FromSeconds(10);
});
builder.Services.AddHostedService<ProcessadorWhatsApp>();
builder.Services.AddHostedService<VendasIA.Api.Features.Agendamentos.NotificadorAgendamentos>();

// ---------- Autenticação e autorização (secure by default) ----------
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOpcoes>>((o, jwtOpcoes) =>
    {
        var jwt = jwtOpcoes.Value;
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Emissor,
            ValidateAudience = true,
            ValidAudience = jwt.Audiencia,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Segredo)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "sub",
            RoleClaimType = "role",
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        };
    });

// Política de fallback = [Authorize] global: todo endpoint sem [AllowAnonymous] exige token.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

// ---------- Rate limiting ----------
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.OnRejected = async (ctx, ct) =>
    {
        if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
        {
            ctx.HttpContext.Response.Headers.RetryAfter = ((int)retry.TotalSeconds).ToString();
        }

        await Results.Problem(statusCode: 429, title: "Muitas requisições. Aguarde um instante e tente novamente.")
            .ExecuteAsync(ctx.HttpContext);
    };

    static string Ip(HttpContext c) => c.Connection.RemoteIpAddress?.ToString() ?? "desconhecido";

    // /login e /pre-cadastro: 5 tentativas por minuto por IP (força bruta).
    o.AddPolicy("login", c => RateLimitPartition.GetFixedWindowLimiter("login:" + Ip(c),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    o.AddPolicy("refresh", c => RateLimitPartition.GetFixedWindowLimiter("refresh:" + Ip(c),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));

    // Geral: 60/min por usuário autenticado; 120/min por IP para anônimos.
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c =>
    {
        var sub = c.User.FindFirst("sub")?.Value;
        return sub is not null
            ? RateLimitPartition.GetFixedWindowLimiter("u:" + sub, _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })
            : RateLimitPartition.GetFixedWindowLimiter("ip:" + Ip(c), _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
});

// ---------- MVC, erros, CORS, health ----------
builder.Services.AddControllers(o => o.Filters.Add<FiltroValidacao>())
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ManipuladorErros>();
builder.Services.AddHealthChecks().AddDbContextCheck<AppDbContext>("postgres", tags: ["ready"]);

var origens = cfg.GetSection("Cors:Origens").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(origens)
    .WithMethods("GET", "POST", "PUT", "DELETE")
    .WithHeaders("Authorization", "Content-Type")
    .AllowCredentials()));

builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Só confia em X-Forwarded-* vindos da rede interna do reverse proxy (configurável).
    foreach (var rede in cfg.GetSection("ProxyReverso:RedesConfiaveis").Get<string[]>() ?? [])
    {
        var partes = rede.Split('/');
        o.KnownNetworks.Add(new Microsoft.AspNetCore.HttpOverrides.IPNetwork(System.Net.IPAddress.Parse(partes[0]), int.Parse(partes[1])));
    }
});

var swaggerHabilitado = dev || cfg.GetValue<bool>("Swagger:HabilitarEmProducao");
if (swaggerHabilitado)
{
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen(o =>
    {
        o.SwaggerDoc("v1", new OpenApiInfo { Title = "VendasIA API", Version = "v1" });
        var esquema = new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" },
        };
        o.AddSecurityDefinition("Bearer", esquema);
        o.AddSecurityRequirement(new OpenApiSecurityRequirement { [esquema] = [] });
        var xml = Path.Combine(AppContext.BaseDirectory, "VendasIA.Api.xml");
        if (File.Exists(xml))
        {
            o.IncludeXmlComments(xml);
        }
    });
}

var app = builder.Build();

// ---------- Pipeline ----------
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();

if (!dev)
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h.XContentTypeOptions = "nosniff";
    h.XFrameOptions = "DENY";
    h["Referrer-Policy"] = "no-referrer";
    h.CacheControl = ctx.Request.Path.StartsWithSegments("/api/v1/publico") ? h.CacheControl : "no-store";
    await next();
});

if (swaggerHabilitado)
{
    // Em produção (se habilitado por configuração), só Admin acessa o Swagger.
    if (!dev)
    {
        app.UseWhen(c => c.Request.Path.StartsWithSegments("/swagger"), b => b.Use(async (ctx, next) =>
        {
            var r = await ctx.AuthenticateAsync(JwtBearerDefaults.AuthenticationScheme);
            if (r.Principal?.IsInRole(Roles.Admin) != true)
            {
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }

            await next();
        }));
    }

    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors();
app.UseAuthentication();
app.UseMiddleware<MiddlewareTenant>();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health/live", new() { Predicate = _ => false }).AllowAnonymous();
app.MapHealthChecks("/health/ready", new() { Predicate = h => h.Tags.Contains("ready") }).AllowAnonymous();

await Inicializacao.ExecutarAsync(app);
app.Run();

/// <summary>Visível para WebApplicationFactory nos testes de integração.</summary>
public partial class Program;
