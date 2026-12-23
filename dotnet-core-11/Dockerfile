# Stage 1: Build and publish using the SDK image
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

# Copy only the .csproj file first to cache NuGet package restores
COPY *.csproj ./
RUN dotnet restore

# Copy the remaining source code and publish the release build
COPY . .
RUN dotnet publish -c Release -o /app/publish

# Stage 2: Run the app using the lightweight ASP.NET runtime image
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080

ENTRYPOINT ["dotnet", "JwtDemo.Api.dll"]
