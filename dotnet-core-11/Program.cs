// JWT demo with ASP.NET Core (.NET 11) minimal APIs.
//
// Flow:
//   1. POST /auth/login  -> checks username/password, signs a JWT with the secret key
//   2. Client sends it on every request:  Authorization: Bearer <token>
//   3. The JwtBearer middleware validates signature, expiry, issuer and audience
//      BEFORE your endpoint runs. [Authorize]/RequireAuthorization() does the rest.
//
// Run:  dotnet run      (listens on http://localhost:5000)

using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// Same values as the FastAPI backend, so tokens work across both.
var jwt = builder.Configuration.GetSection("Jwt");
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt["Key"]!));
var issuer = jwt["Issuer"]!;
var audience = jwt["Audience"]!;
var lifetime = TimeSpan.FromMinutes(jwt.GetValue<int>("LifetimeMinutes"));

// ---------------------------------------------------------------------------
// 2) Validating tokens: register the JwtBearer authentication handler
// ---------------------------------------------------------------------------
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false; // keep "sub", "role" etc. as-is (no long SOAP claim names)
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ValidateIssuer = true,
            ValidIssuer = issuer,
            ValidateAudience = true,
            ValidAudience = audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero,     // default is 5 minutes of tolerance
            NameClaimType = "name",
            RoleClaimType = "role",
        };

        // Return a readable reason in the response body (handy for the demo UI)
        options.Events = new JwtBearerEvents
        {
            OnChallenge = async ctx =>
            {
                ctx.HandleResponse();
                var reason = ctx.AuthenticateFailure switch
                {
                    SecurityTokenExpiredException => "Token has expired",
                    SecurityTokenInvalidSignatureException => "Invalid signature - token was tampered with",
                    null => "Missing Authorization: Bearer <token> header",
                    var ex => $"Invalid token: {ex.Message}",
                };
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await ctx.Response.WriteAsJsonAsync(new { detail = reason });
            },
            OnForbidden = async ctx =>
            {
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new { detail = "Admin role required" });
            },
        };
    });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("AdminOnly", p => p.RequireRole("admin"));

builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
    p.WithOrigins("http://localhost:4200").AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

// Fake user store (hash passwords in real life!)
var users = new Dictionary<string, (string Password, string Name, string Role)>
{
    ["alice"] = ("password123", "Alice Admin", "admin"),
    ["bob"] = ("password123", "Bob User", "user"),
};

// ---------------------------------------------------------------------------
// 1) Creating a token
// ---------------------------------------------------------------------------
app.MapPost("/auth/login", (LoginRequest req) =>
{
    if (!users.TryGetValue(req.Username, out var user) || user.Password != req.Password)
        return Results.Json(new { detail = "Invalid username or password" }, statusCode: 401);

    var descriptor = new SecurityTokenDescriptor
    {
        Issuer = issuer,
        Audience = audience,
        IssuedAt = DateTime.UtcNow,
        Expires = DateTime.UtcNow.Add(lifetime),
        SigningCredentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256),
        Claims = new Dictionary<string, object>
        {
            ["sub"] = req.Username,
            ["name"] = user.Name,
            ["role"] = user.Role,
            ["issued_by"] = "dotnet-core-11",
        },
    };
    var token = new JsonWebTokenHandler().CreateToken(descriptor);

    return Results.Ok(new
    {
        access_token = token,
        token_type = "Bearer",
        expires_in = (int)lifetime.TotalSeconds,
    });
});

app.MapGet("/api/public", () =>
    new { backend = "dotnet-core-11", message = "Anyone can see this - no token needed." });

app.MapGet("/api/profile", (ClaimsPrincipal user) => new
{
    backend = "dotnet-core-11",
    message = $"Hello {user.Identity!.Name}! Your token is valid.",
    claims = user.Claims
        .GroupBy(c => c.Type)
        .ToDictionary(g => g.Key, g => g.Count() == 1 ? (object)g.First().Value : g.Select(c => c.Value)),
}).RequireAuthorization();

app.MapGet("/api/admin", (ClaimsPrincipal user) => new
{
    backend = "dotnet-core-11",
    message = $"Welcome to the admin area, {user.Identity!.Name}.",
}).RequireAuthorization("AdminOnly");

app.Run();

record LoginRequest(string Username, string Password);
