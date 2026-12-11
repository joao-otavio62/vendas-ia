# syntax=docker/dockerfile:1
# Multi-stage: SDK só no build; runtime enxuto, sem shell de build, usuário não-root.
# TODO(supply-chain): fixar as imagens por digest (@sha256:...) após o primeiro pull verificado.
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY Directory.Build.props VendasIA.sln ./
COPY src/VendasIA.Api/VendasIA.Api.csproj src/VendasIA.Api/
COPY tests/VendasIA.Tests/VendasIA.Tests.csproj tests/VendasIA.Tests/
RUN dotnet restore src/VendasIA.Api/VendasIA.Api.csproj
COPY src/ src/
RUN dotnet publish src/VendasIA.Api/VendasIA.Api.csproj -c Release -o /app --no-restore

# Imagem Debian (não Alpine): inclui ICU e tzdata, necessários para pt-BR e America/Sao_Paulo.
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080 \
    DOTNET_RUNNING_IN_CONTAINER=true
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "VendasIA.Api.dll"]
