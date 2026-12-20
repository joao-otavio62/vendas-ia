using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.PostgreSql;
using VendasIA.Api.Domain;
using VendasIA.Api.Infrastructure.Persistence;
using VendasIA.Api.Infrastructure.Security;

namespace VendasIA.Tests.Integration;

/// <summary>
/// Critérios de aceite de segurança (seção 5 do escopo), contra um PostgreSQL real em container:
/// 401 sem token · 404 ao acessar cliente de outro vendedor · 429 na IA em menos de 2,5 s.
/// Requer Docker. Rodar: dotnet test --filter Category=Integracao
/// </summary>
[Trait("Category", "Integracao")]
public sealed class SegurancaApiTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _pg = new PostgreSqlBuilder().WithImage("postgres:16-alpine").Build();
    private WebApplicationFactory<Program> _app = null!;

    public async Task InitializeAsync()
    {
        await _pg.StartAsync();
        _app = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Development");
            b.UseSetting("ConnectionStrings:Postgres", _pg.GetConnectionString());
            b.UseSetting("Jwt:Segredo", "segredo-de-teste-com-mais-de-32-caracteres!!");
            b.UseSetting("Criptografia:ChaveDados", Convert.ToBase64String(Enumerable.Repeat((byte)7, 32).ToArray()));
            b.UseSetting("Criptografia:ChaveIndice", Convert.ToBase64String(Enumerable.Repeat((byte)9, 32).ToArray()));
            b.UseSetting("Pagamentos:WebhookSecret", "whsec_teste");
            b.UseSetting("Llm:Provedor", "Heuristico");
        });
        _ = _app.Server; // força a inicialização (EnsureCreated em Development)
    }

    public async Task DisposeAsync()
    {
        await _app.DisposeAsync();
        await _pg.DisposeAsync();
    }

    [Fact]
    public async Task Rota_privada_sem_token_retorna_401()
    {
        var resp = await _app.CreateClient().GetAsync("/api/v1/clientes");
        resp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task LoginDefineCookieDeRefreshSemPersistencia()
    {
        const string email = "sessao@teste.com";
        const string senha = "SenhaForte123";
        using (var escopo = _app.Services.CreateScope())
        {
            var db = escopo.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Vendedores.Add(new Vendedor
            {
                Nome = email, Email = email, StatusAssinatura = StatusAssinatura.Ativo, CriadoEm = DateTimeOffset.UtcNow,
                SenhaHash = escopo.ServiceProvider.GetRequiredService<IHashSenha>().Gerar(senha),
            });
            await db.SaveChangesAsync();
        }

        var login = await _app.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new { email, senha });
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        login.Headers.TryGetValues("Set-Cookie", out var setCookie).Should().BeTrue();
        var cookie = setCookie.Should().ContainSingle().Which.ToLowerInvariant();
        cookie.Should().Contain("vendasia_rt=");
        cookie.Should().NotContain("expires=");
        cookie.Should().NotContain("max-age=");
    }

    [Fact]
    public async Task Cliente_de_outro_vendedor_retorna_404()
    {
        var a = await ClienteLogadoAsync("a@teste.com");
        var b = await ClienteLogadoAsync("b@teste.com");

        var criado = await a.PostAsJsonAsync("/api/v1/clientes", new
        {
            tipoPessoa = "PF", nomeOuRazaoSocial = "Cliente do A", documento = "529.982.247-25", telefone = "11999998888",
        });
        criado.StatusCode.Should().Be(HttpStatusCode.Created);
        var id = (await criado.Content.ReadFromJsonAsync<Dictionary<string, object>>())!["id"].ToString();

        var listaA = await a.GetAsync("/api/v1/clientes");
        using var conteudoListaA = JsonDocument.Parse(await listaA.Content.ReadAsStringAsync());
        conteudoListaA.RootElement.GetProperty("totalItens").GetInt32().Should().Be(1);
        conteudoListaA.RootElement.GetProperty("itens").EnumerateArray()
            .Select(c => c.GetProperty("id").GetString()).Should().Contain(id);
        (await a.GetAsync($"/api/v1/clientes/{id}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await b.GetAsync($"/api/v1/clientes/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await b.GetAsync($"/api/v1/clientes/{id}/resumo-financeiro")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        var listaB = await b.GetFromJsonAsync<Dictionary<string, object>>("/api/v1/clientes");
        listaB!["totalItens"].ToString().Should().Be("0");
    }

    [Fact]
    public async Task Lista_de_clientes_inclui_categorias_compradas_distintas_e_lista_vazia_sem_compras()
    {
        var http = await ClienteLogadoAsync("categorias@teste.com");
        var clienteComCompras = await CriarClienteAsync(http, "Cliente com compras", "11999998881");
        var clienteSemCompras = await CriarClienteAsync(http, "Cliente sem compras", "11999998882");

        var categoriaA = await CriarCategoriaAsync(http, "Bebidas");
        var categoriaB = await CriarCategoriaAsync(http, "Laticínios");
        var produtoA = await CriarProdutoAsync(http, categoriaA, "Suco");
        var produtoA2 = await CriarProdutoAsync(http, categoriaA, "Água");
        var produtoB = await CriarProdutoAsync(http, categoriaB, "Leite");

        await RegistrarCompraAsync(http, clienteComCompras, categoriaA, produtoA);
        await RegistrarCompraAsync(http, clienteComCompras, categoriaA, produtoA2);
        await RegistrarCompraAsync(http, clienteComCompras, categoriaB, produtoB);

        var resposta = await http.GetAsync("/api/v1/clientes");
        resposta.StatusCode.Should().Be(HttpStatusCode.OK);
        using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        var clientes = json.RootElement.GetProperty("itens").EnumerateArray().ToList();
        var resultadoComCompras = clientes.Single(c => c.GetProperty("id").GetString() == clienteComCompras);
        var categorias = resultadoComCompras.GetProperty("categoriasCompradas").EnumerateArray()
            .Select(c => c.GetString()).ToList();
        categorias.Should().BeEquivalentTo("Bebidas", "Laticínios");
        categorias.Should().OnlyHaveUniqueItems();

        var resultadoSemCompras = clientes.Single(c => c.GetProperty("id").GetString() == clienteSemCompras);
        resultadoSemCompras.GetProperty("categoriasCompradas").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task Duas_mensagens_para_a_ia_em_menos_de_2500ms_retornam_429()
    {
        var c = await ClienteLogadoAsync("ia@teste.com");

        var primeira = await c.PostAsJsonAsync("/api/v1/ia/mensagens", new { texto = "nome: Ana\ntelefone: 11999998888" });
        var segunda = await c.PostAsJsonAsync("/api/v1/ia/mensagens", new { texto = "quantidade: 2" });

        primeira.StatusCode.Should().Be(HttpStatusCode.OK);
        segunda.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        segunda.Headers.RetryAfter.Should().NotBeNull();
    }

    private async Task<HttpClient> ClienteLogadoAsync(string email)
    {
        const string senha = "SenhaForte123";
        using (var escopo = _app.Services.CreateScope())
        {
            var db = escopo.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Vendedores.Add(new Vendedor
            {
                Nome = email, Email = email, StatusAssinatura = StatusAssinatura.Ativo, CriadoEm = DateTimeOffset.UtcNow,
                SenhaHash = escopo.ServiceProvider.GetRequiredService<IHashSenha>().Gerar(senha),
            });
            await db.SaveChangesAsync();
        }

        var cliente = _app.CreateClient();
        var login = await cliente.PostAsJsonAsync("/api/v1/auth/login", new { email, senha });
        login.EnsureSuccessStatusCode();
        var sessao = await login.Content.ReadFromJsonAsync<Dictionary<string, object>>();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao!["accessToken"].ToString());
        return cliente;
    }

    private static async Task<string> CriarClienteAsync(HttpClient http, string nome, string telefone)
    {
        var resposta = await http.PostAsJsonAsync("/api/v1/clientes", new
        {
            tipoPessoa = "PF", nomeOuRazaoSocial = nome, telefone,
        });
        resposta.StatusCode.Should().Be(HttpStatusCode.Created);
        using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("id").GetString()!;
    }

    private static async Task<string> CriarCategoriaAsync(HttpClient http, string nome)
    {
        var resposta = await http.PostAsJsonAsync("/api/v1/tipos-produto", new { nome });
        resposta.StatusCode.Should().Be(HttpStatusCode.Created);
        using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("id").GetString()!;
    }

    private static async Task<string> CriarProdutoAsync(HttpClient http, string categoriaId, string nome)
    {
        var resposta = await http.PostAsJsonAsync("/api/v1/produtos", new
        {
            tipoProdutoId = categoriaId, nome, precoBase = 10m, quantidadeParcelas = 1,
        });
        resposta.StatusCode.Should().Be(HttpStatusCode.Created);
        using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("id").GetString()!;
    }

    private static async Task RegistrarCompraAsync(HttpClient http, string clienteId, string categoriaId, string produtoId)
    {
        var resposta = await http.PostAsJsonAsync("/api/v1/vendas", new
        {
            clienteId, tipoProdutoId = categoriaId, produtoId, quantidade = 1,
        });
        resposta.StatusCode.Should().Be(HttpStatusCode.Created);
    }
}
