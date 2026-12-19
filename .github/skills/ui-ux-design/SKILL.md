---
name: ui-ux-design
description: Criar e revisar especificacoes visuais e de interacao acessiveis para interfaces SaaS web. Use ao desenhar telas, fluxos, componentes, transicoes ou identidade visual do VendasIA.
---

# Skill de Design UI/UX

1. Leia `docs/AGENTES-IA.md`, o fluxo atual e os componentes relevantes antes de propor mudancas.
2. Identifique usuario, tarefa principal, contexto, dispositivo e estados de carregamento, vazio,
   sucesso e erro. Nao desenhe apenas a tela ideal.
3. Entregue uma especificacao implementavel: estrutura, hierarquia, espacamento, tipografia,
   cores, componentes, responsividade, estados e criterios de aceite.
4. Dê ao VendasIA uma linguagem visual coerente e propria. Evite layouts genericos, gradientes,
   cards, icones ou animacoes decorativas sem justificativa funcional. Use conteudo concreto e
   adequado ao contexto de vendedores brasileiros.
5. Use movimento somente quando comunicar estado ou orientar a atencao. Defina transicao,
   duracao e comportamento de interrupcao; respeite `prefers-reduced-motion` e nao dependa de
   movimento para transmitir informacao.
6. Revise contraste, foco visivel, ordem de teclado, rotulos, feedback de formulario e leitor de
   tela. Inclua criterios WCAG relevantes na especificacao.
7. Se recomendar uma biblioteca, consulte primeiro documentacao oficial, release atual,
   compatibilidade com o stack instalado e custo de manutencao. Prefira recursos existentes ou CSS
   quando suficientes; nao instale pacotes sem justificativa.
8. Declare o que foi inspecionado e se a validacao visual foi realmente executada. Nao diga que uma
   tela foi testada visualmente sem navegador ou evidencia.
