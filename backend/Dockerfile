FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
# Placeholders: the EF tooling starts the app's host to discover the DbContext. Nothing connects at build time.
ENV ASPNETCORE_ENVIRONMENT=Development \
    ConnectionStrings__Default="Host=localhost;Database=build" \
    Supabase__Url="https://example.supabase.co"
COPY . .
RUN dotnet tool restore
RUN dotnet publish src/GjejVend.Api -c Release -o /app
RUN dotnet ef migrations bundle -p src/GjejVend.Infrastructure -s src/GjejVend.Api -o /bundle/efbundle

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS migrate
WORKDIR /bundle
COPY --from=build /bundle .
USER app
ENTRYPOINT ["./efbundle"]

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS api
WORKDIR /app
COPY --from=build /app .
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "GjejVend.Api.dll"]
