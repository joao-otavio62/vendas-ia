#!/usr/bin/env bash
# Gera a migração EF Core inicial usando um container do SDK .NET (não precisa do SDK instalado).
# Depois de gerar, commite a pasta Migrations/: em Production a API recusa subir sem migrações.
set -euo pipefail
raiz="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
nome="${1:-Inicial}"
docker run --rm -v "$raiz:/src" -w /src mcr.microsoft.com/dotnet/sdk:8.0 bash -c '
  set -euo pipefail
  dotnet tool install --global dotnet-ef --version 8.0.11 >/dev/null
  export PATH="$PATH:/root/.dotnet/tools"
  dotnet ef migrations add "$0" --project src/VendasIA.Api --output-dir Infrastructure/Persistence/Migrations
' "$nome"
echo "Migração '$nome' gerada em backend/src/VendasIA.Api/Infrastructure/Persistence/Migrations"
