# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Não lançado] — 2026-12-11

### Added
- Backend ASP.NET Core 8: autenticação JWT + refresh em cookie, pré-cadastro com checkout Stripe
  (ou simulado em dev) e ativação por webhook assinado, contas de teste para Admin.
- Catálogo hierárquico (Tipo → Produto), clientes com dados pessoais cifrados e busca por blind
  index, vendas com preço congelado, resumo financeiro (7 dias, mês e ano vigentes).
- Motor de cadastro assistido por IA (OpenAI Structured Outputs ou extrator heurístico local) com
  máquina de estados, cobrança de campos faltantes, confirmação explícita e cooldown de 2,5 s.
- Webhook do WhatsApp Cloud API com identificação do vendedor pelo número e comandos 1/2/3.
- Frontend Angular 19 + Tailwind: landing com simulador interativo, telas de catálogo, clientes
  com sub-abas de perfil e gráfico, chat da IA, venda manual com select dependente, conta e admin;
  tema Sistema/Claro/Escuro.
- Docker Compose de desenvolvimento e produção, CI no GitHub Actions, Dependabot e ADR 0001.
