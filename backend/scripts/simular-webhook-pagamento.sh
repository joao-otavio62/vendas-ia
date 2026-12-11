#!/usr/bin/env bash
# Desenvolvimento: simula o Stripe confirmando o pagamento de um vendedor, ASSINANDO o evento
# com o mesmo segredo configurado na API (Pagamentos__WebhookSecret). Sem assinatura válida,
# a API rejeita — exatamente como em produção.
# Uso: ./simular-webhook-pagamento.sh <vendedorId> [url-da-api]
set -euo pipefail
vendedor="${1:?informe o vendedorId}"
api="${2:-http://localhost:5080}"
segredo="${PAGAMENTOS_WEBHOOK_SECRET:?exporte PAGAMENTOS_WEBHOOK_SECRET com o mesmo valor do .env}"
ts="$(date +%s)"
corpo=$(printf '{"id":"evt_sim_%s","type":"checkout.session.completed","data":{"object":{"client_reference_id":"%s","payment_status":"paid","customer":"cus_sim_%s"}}}' "$ts" "$vendedor" "$vendedor")
assinatura="$(printf '%s.%s' "$ts" "$corpo" | openssl dgst -sha256 -hmac "$segredo" -hex | sed 's/^.*= //')"
curl -fsS -X POST "$api/api/v1/webhooks/pagamentos" \
  -H "Content-Type: application/json" \
  -H "Stripe-Signature: t=$ts,v1=$assinatura" \
  --data-binary "$corpo"
echo "Webhook enviado. O vendedor $vendedor deve estar Ativo."
