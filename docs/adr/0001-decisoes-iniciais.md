# ADR 0001 — Decisões de arquitetura iniciais

Data: 2026-12-11 · Status: aceita

## Contexto

O escopo v2.0 pede um SaaS multi-tenant (.NET + Angular) com cadastro assistido por IA (web e
WhatsApp), pagamento via gateway e isolamento estrito entre vendedores. O projeto também serve
de portfólio, então precisa subir localmente sem contas pagas.

## Decisões

1. **Monorepo com `backend/` e `frontend/` separados**, cada um com seu Dockerfile. O nginx do
   front faz proxy de `/api` para a API: front e API ficam na **mesma origem**, o que permite
   refresh token em cookie `SameSite=Strict` e dispensa CORS em produção.
2. **Um projeto de API organizado por funcionalidade** (`Features/Clientes`, `Features/Ia`…), em
   vez de quatro projetos (Domain/Application/Infrastructure/Api). Com um único desenvolvedor e
   este tamanho, a separação em pastas basta; separar em projetos vira trabalho só quando surgir
   um segundo consumidor do domínio.
3. **PostgreSQL** (escolhido entre as opções do escopo) — `jsonb` para o rascunho da IA, `xmin`
   para concorrência otimista e `SELECT … FOR UPDATE` para o cooldown.
4. **Isolamento multi-tenant em três camadas**: Global Query Filter (leitura), carimbo e
   verificação do `VendedorId` em `SaveChanges` (escrita, falha fechada) e chaves estrangeiras
   compostas `(VendedorId, Id)` no banco (uma venda não referencia cliente/produto de outro tenant
   nem com bug na aplicação). *Adiado (Tier 2):* Row-Level Security do PostgreSQL como 4ª camada.
5. **Dados pessoais cifrados na aplicação (AES-256-GCM)** + **blind index HMAC** para buscar por
   CPF/CNPJ e telefone sem decifrar a tabela. Consequência: busca por documento/telefone é **exata**
   (não parcial); a busca por nome continua parcial (o nome não é cifrado).
6. **A IA não escolhe IDs nem grava nada.** Ela devolve texto em JSON (schema estrito); o backend
   resolve o produto contra o catálogo de forma determinística e passa tudo pelos mesmos
   validadores FluentValidation do formulário manual. Ambiguidade nunca é resolvida "no chute".
7. **Cooldown de 2,5 s por vendedor** lido de `SessaoConversaIA.UltimaRequisicaoEm`, com a linha do
   vendedor travada durante a checagem — vale entre canais (web e WhatsApp ao mesmo tempo).
   Sem Redis: uma dependência a menos; trocar é local (`GuardaCooldown`).
8. **Provedores trocáveis por configuração**: `Llm:Provedor = Heuristico | OpenAI` e
   `Pagamentos:Provedor = Simulado | Stripe`. Os modos locais existem para desenvolvimento e
   demonstração; o `Simulado` é **recusado na inicialização em Production**, e mesmo nele a conta
   só ativa por webhook com assinatura HMAC válida.
9. **Access token só em memória no front; refresh token em cookie httpOnly**, rotacionado a cada
   uso, com revogação da família inteira se um token antigo for reutilizado.

## Riscos aceitos (com gatilho para revisitar)

- **Fila do WhatsApp em memória** (`FilaWhatsApp`): se o processo cair com mensagens na fila, elas
  se perdem. Gatilho: primeiro cliente pagante usando WhatsApp → trocar por outbox em tabela ou
  Redis Streams.
- **Uma instância da API**: o processador do WhatsApp é um `BackgroundService` local. Escalar
  horizontalmente exige a fila durável acima.
- **Áudio do WhatsApp não é transcrito**: a mensagem recebe resposta pedindo texto.
- **Rotação de chave de criptografia**: o formato `v1:` está pronto para versões, mas o
  procedimento de recifrar ainda não existe.

## Alternativas rejeitadas

- *Clean Architecture em 4 projetos* — custo de cerimônia maior que o benefício neste tamanho.
- *Deixar a IA devolver o `ProdutoId`* — abriria espaço para prompt injection escolher registros.
- *Token em localStorage* — legível por qualquer script injetado (XSS).
