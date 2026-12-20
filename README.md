# VendasIA — cadastro de clientes e vendas com IA

Last updated: 2026-12-11 03:23 AM -03

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

SaaS para vendedores e representantes autônomos: o vendedor escreve a venda em texto livre (no
painel web ou no WhatsApp), a IA extrai cliente, produto e quantidade, pergunta o que faltou e
**só grava depois da confirmação explícita**. Inclui catálogo hierárquico (Tipo → Produto),
listagem de clientes com sub-abas de perfil e cards financeiros (semana, mês e ano).

## Contents

- [Estrutura](#estrutura)
- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Subir em desenvolvimento](#subir-em-desenvolvimento)
- [Subir em produção (local)](#subir-em-produção-local)
- [Configuração e segredos](#configuração-e-segredos)
- [Fluxo ponta a ponta](#fluxo-ponta-a-ponta)
- [Segurança](#segurança)
- [Testes](#testes)
- [API](#api)
- [Solução de problemas](#solução-de-problemas)
- [Limitações conhecidas](#limitações-conhecidas)

## Estrutura

```
backend/                 API ASP.NET Core 8 (C#), EF Core + PostgreSQL
  src/VendasIA.Api/
    Domain/              entidades e enums
    Features/            Auth, Admin, Catalogo, Clientes, Vendas, Ia, Webhooks, Conta
    Infrastructure/      persistência, tenancy, criptografia, LLM, pagamentos, WhatsApp
  tests/VendasIA.Tests/  xUnit — unitários e integração (Testcontainers)
  scripts/               migração inicial e simulação de webhook de pagamento
frontend/                Angular 19 (standalone + signals) + Tailwind CSS + Chart.js
docs/adr/                decisões de arquitetura
docker-compose.dev.yml   Postgres + API (Development) + front com hot-reload
docker-compose.prod.yml  Postgres + API (Production) + nginx servindo o front
```

<sub>[↑ Back to contents](#contents)</sub>

## Arquitetura

```mermaid
flowchart LR
  subgraph Cliente
    B[Navegador<br/>Angular SPA]
    W[WhatsApp do vendedor]
  end
  subgraph Borda["Rede pública"]
    N[nginx<br/>SPA + proxy /api]
    META[WhatsApp Cloud API]
    STRIPE[Stripe]
  end
  subgraph Interna["Rede interna (docker)"]
    API[ASP.NET Core API]
    DB[(PostgreSQL)]
  end
  LLM[OpenAI<br/>Structured Outputs]

  B -->|HTTPS, JWT em memória<br/>refresh em cookie httpOnly| N --> API
  W --> META -->|webhook HMAC| API
  STRIPE -->|webhook HMAC| API
  API -->|checkout| STRIPE
  API -->|resposta| META
  API -->|texto → JSON| LLM
  API --> DB
```

Máquina de estados do cadastro assistido (RF04):

```mermaid
stateDiagram-v2
  [*] --> Coletando: mensagem (extração pela IA)
  Coletando --> Coletando: ainda faltam campos<br/>(IA lista os faltantes)
  Coletando --> AguardandoConfirmacao: 100% dos campos
  AguardandoConfirmacao --> Coletando: Editar / nova mensagem
  AguardandoConfirmacao --> Concluido: Confirmar<br/>(grava Cliente + Venda)
  Coletando --> Cancelado: Cancelar
  AguardandoConfirmacao --> Cancelado: Cancelar
  Concluido --> [*]
  Cancelado --> [*]
```

Decisões e trade-offs: [docs/adr/0001-decisoes-iniciais.md](docs/adr/0001-decisoes-iniciais.md).

<sub>[↑ Back to contents](#contents)</sub>

## Pré-requisitos

- Docker com Compose v2 (é o caminho mais simples — não precisa de .NET nem Node instalados).
- Para rodar fora do Docker: .NET SDK 8, Node 22, PostgreSQL 16.
- `openssl` para gerar segredos.

<sub>[↑ Back to contents](#contents)</sub>

## Subir em desenvolvimento

```bash
cp .env.example .env
# Preencha os segredos (exemplos de geração):
sed -i "s|^JWT_SEGREDO=.*|JWT_SEGREDO=$(openssl rand -base64 48)|" .env
sed -i "s|^CRIPTO_CHAVE_DADOS=.*|CRIPTO_CHAVE_DADOS=$(openssl rand -base64 32)|" .env
sed -i "s|^CRIPTO_CHAVE_INDICE=.*|CRIPTO_CHAVE_INDICE=$(openssl rand -base64 32)|" .env
sed -i "s|^SEED_ADMIN_SENHA=.*|SEED_ADMIN_SENHA=TroqueEstaSenha123|" .env

docker compose -f docker-compose.dev.yml up --build
```

- No Windows, se ainda não existir `.env`, use `Copy-Item .env.example .env` e preencha as chaves
  indicadas acima antes de iniciar. O Postgres do Compose fica disponível em `localhost:5433`
  por padrão, evitando conflito com uma instalação local na porta `5432`; ajuste `POSTGRES_PORT`
  no `.env` se necessário.
- Front: http://localhost:4200 · Swagger: http://localhost:5080/swagger
- Entre com `SEED_ADMIN_EMAIL` / `SEED_ADMIN_SENHA` e use **Cadastro teste** para criar contas
  já ativas, ou siga o fluxo de assinatura com o gateway simulado (abaixo).
- Em Development sem migrações, a API cria o esquema com `EnsureCreated`. Antes de ir para
  produção, gere e commite a migração inicial:

```bash
./backend/scripts/gerar-migracao-inicial.sh
```

**Simulando o pagamento** (gateway `Simulado`): depois do cadastro, a página de checkout simulado
mostra o comando. Ele assina o evento com `PAGAMENTOS_WEBHOOK_SECRET`, exatamente como o Stripe:

```bash
export PAGAMENTOS_WEBHOOK_SECRET=whsec_troque_em_dev   # mesmo valor do .env
./backend/scripts/simular-webhook-pagamento.sh <vendedorId>
```

**Sem Docker:** `cd backend && dotnet run --project src/VendasIA.Api --launch-profile Development`
(configure os segredos com `dotnet user-secrets` ou variáveis de ambiente) e
`cd frontend && npm ci && npm run dev` (o proxy do Angular encaminha `/api` para a porta 5080).

<sub>[↑ Back to contents](#contents)</sub>

## Subir em produção (local)

```bash
# .env com: LLM_PROVEDOR=OpenAI + LLM_API_KEY, chaves Stripe (sk_test_ serve), price IDs,
# PAGAMENTOS_WEBHOOK_SECRET (whsec_ do endpoint) e URL_PUBLICA (ex.: http://localhost:8080)
docker compose -f docker-compose.prod.yml --env-file .env up --build -d
```

Em Production: Swagger desligado (ou só Admin, com `Swagger__HabilitarEmProducao=true`), HTTPS +
HSTS, CORS restrito a `URL_PUBLICA`, contêineres somente-leitura e sem root, e a API recusa subir
com gateway simulado ou sem migrações. Coloque um proxy TLS (Caddy, Traefik ou load balancer) na
frente da porta 8080.

Webhooks a registrar:

| Serviço | URL | Segredo |
|---|---|---|
| Stripe | `https://seu-dominio/api/v1/webhooks/pagamentos` — eventos `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted` | `PAGAMENTOS_WEBHOOK_SECRET` (`whsec_…`) |
| Meta (WhatsApp) | `https://seu-dominio/api/v1/webhooks/whatsapp` — campo `messages` | `WHATSAPP_APP_SECRET` (HMAC) e `WHATSAPP_VERIFY_TOKEN` (handshake) |

Para testar o Stripe localmente: `stripe listen --forward-to localhost:8080/api/v1/webhooks/pagamentos`.

<sub>[↑ Back to contents](#contents)</sub>

## Configuração e segredos

Todos os segredos vêm de variáveis de ambiente (ou de um cofre que as injete). Modelos:
[`.env.example`](.env.example) (Docker) e
[`backend/src/VendasIA.Api/appsettings.Example.json`](backend/src/VendasIA.Api/appsettings.Example.json).
A API valida as opções obrigatórias ao iniciar e **falha na subida** se faltar alguma.

| Variável | Uso |
|---|---|
| `JWT_SEGREDO` | assinatura HMAC dos access tokens (≥ 32 caracteres) |
| `CRIPTO_CHAVE_DADOS` | AES-256 dos dados pessoais de clientes — **perder = perder os dados; faça backup no cofre** |
| `CRIPTO_CHAVE_INDICE` | HMAC do blind index de busca (diferente da anterior) |
| `LLM_PROVEDOR` / `LLM_API_KEY` | `Heuristico` (local, sem custo) ou `OpenAI` |
| `PAGAMENTOS_PROVEDOR` / `STRIPE_*` | `Simulado` (só dev) ou `Stripe` |
| `WHATSAPP_*` | WhatsApp Cloud API |
| `SEED_ADMIN_*` | admin criado na primeira subida |

Use uma chave de API do LLM e do Stripe **exclusiva deste app** (custos e auditoria ficam atribuídos a ele).

<sub>[↑ Back to contents](#contents)</sub>

## Fluxo ponta a ponta

1. Landing → **Assinar** → cadastro → checkout (Stripe ou simulado). Conta nasce `PendentePagamento`.
2. Webhook assinado confirma → conta `Ativo` → login liberado. (Ou: Admin cria conta em **Cadastro teste**.)
3. **Catálogo**: crie tipos (ex.: Bijuterias) e produtos com nome, preço base e quantidade
   obrigatória de parcelas (inteiro positivo).
4. **Cadastro com IA**: `vendi 2 colares pra Ana Lima, CPF 529.982.247-25, tel 11 98888-7777`
   → a IA pede o que falta → resumo → **Confirmar** grava Cliente + Venda (preço congelado).
5. **WhatsApp**: vincule o número em **Minha conta** e mande a mesma mensagem ao número oficial;
   responda `1` (confirmar), `2` (editar) ou `3` (cancelar).
6. **Clientes**: busque, filtre por tipo comprado, clique no nome → sub-aba com ficha, cards
   (7 dias, mês, ano), gráfico e histórico.

<sub>[↑ Back to contents](#contents)</sub>

## Segurança

- Política global `[Authorize]` (fallback policy); `[AllowAnonymous]` só em landing, login,
  pré-cadastro, refresh/logout e webhooks.
- Isolamento por vendedor: Global Query Filter + verificação na escrita + FKs compostas no banco.
  Cliente de outro vendedor → **404** (não confirma que existe).
- Rate limiting: 5/min por IP em login e pré-cadastro; 60/min por usuário; cooldown de 2,5 s na IA
  por vendedor → **429** com `Retry-After`.
- Senhas com BCrypt (fator 12) e tempo de resposta uniforme para e-mail inexistente.
- Webhooks com HMAC-SHA256 em tempo constante, janela anti-replay (Stripe) e idempotência por id do evento.
- IA só como parser: prompt com bloco de dados delimitado, JSON Schema estrito, catálogo resolvido
  no backend e mesmos validadores do formulário manual.
- Logs em JSON sem dados pessoais nem mensagens dos usuários; auditoria (`logs_auditoria`) guarda
  só entidade, id, ação e origem (`WebManual`, `IA_Web`, `IA_WhatsApp`).
- Front: CSP estrita no nginx, fontes auto-hospedadas, sem tokens em `localStorage`.

<sub>[↑ Back to contents](#contents)</sub>

## Testes

```bash
cd backend && dotnet test                                   # unitários + integração (precisa de Docker)
cd backend && dotnet test --filter "Category!=Integracao"   # só unitários
cd frontend && npm run test:ci                              # Karma + ChromeHeadless
```

Os testes de integração cobrem os critérios de aceite de segurança: 401 sem token, 404 ao acessar
cliente de outro vendedor e 429 na segunda mensagem à IA em menos de 2,5 s.

<sub>[↑ Back to contents](#contents)</sub>

## API

Prefixo `/api/v1`. Documentação interativa no Swagger em Development.

| Método | Rota | Acesso |
|---|---|---|
| GET | `/publico/planos` | público |
| POST | `/auth/pre-cadastro`, `/auth/login`, `/auth/refresh`, `/auth/logout` | público |
| GET | `/auth/me` | autenticado |
| GET/POST/PUT/DELETE | `/tipos-produto`, `/produtos?tipoProdutoId=` | autenticado |
| GET/POST/PUT | `/clientes`, `/clientes/{id}` | autenticado |
| GET | `/clientes/{id}/resumo-financeiro`, `/clientes/{id}/compras` | autenticado |
| POST | `/vendas` | autenticado |
| GET/POST | `/ia/sessao-ativa`, `/ia/mensagens`, `/ia/sessoes/{id}/confirmar\|editar\|cancelar` | autenticado |
| PUT | `/conta/whatsapp` | autenticado |
| GET/POST | `/admin/contas-teste` | Admin |
| GET/POST | `/webhooks/whatsapp`, `/webhooks/pagamentos` | assinatura HMAC |
| GET | `/health/live`, `/health/ready` | público |

<sub>[↑ Back to contents](#contents)</sub>

## Solução de problemas

| Sintoma | Causa provável e correção |
|---|---|
| API não sobe: `Criptografia:ChaveDados deve ter 32 bytes` | Gere com `openssl rand -base64 32` (32 bytes, não 32 caracteres). |
| API não sobe em Production: `Nenhuma migração EF Core encontrada` | Rode `backend/scripts/gerar-migracao-inicial.sh` e commite `Migrations/`. |
| Login retorna 403 "Pagamento pendente" | O webhook ainda não chegou. Em dev, use o script de simulação; com Stripe, verifique o `whsec_`. |
| Webhook retorna 401 | Segredo diferente entre gateway e API, corpo alterado por proxy ou relógio com mais de 5 min de diferença. |
| WhatsApp responde "número não vinculado" | Cadastre o número em **Minha conta** (com DDD). Números antigos sem o 9º dígito são tratados automaticamente. |
| 429 no chat da IA | Cooldown de 2,5 s entre mensagens do mesmo vendedor — aguarde. |
| Primeiro CI com aviso no passo "Formatação" | Rode `dotnet format backend/VendasIA.sln` e commite. |

<sub>[↑ Back to contents](#contents)</sub>

## Limitações conhecidas

- Fila do WhatsApp em memória e uma única instância da API (ver ADR 0001).
- Áudios do WhatsApp não são transcritos.
- Busca por CPF/CNPJ/telefone é exata (dados cifrados); por nome é parcial.
- A IA cadastra **uma venda (um produto) por confirmação**.
- Lock files (`packages.lock.json`) e a migração inicial devem ser gerados no primeiro
  `dotnet restore` / script e commitados.

<sub>[↑ Back to contents](#contents)</sub>
