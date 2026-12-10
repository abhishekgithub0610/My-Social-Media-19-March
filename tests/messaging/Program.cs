using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using MySocialMedia.Api.Controllers;
using MySocialMedia.Api.SignalR;
using MySocialMedia.Application.Features.Messaging;
using MySocialMedia.Application.Features.Slambook;
using MySocialMedia.Domain.Entities;
using MySocialMedia.Persistence.Repositories;
using PandeyFurniture.Api.Extensions;
using PandeyFurniture.Application.Interfaces.Services;
using PandeyFurniture.Domain.Entities;
using PandeyFurniture.Infrastructure.Identity;
using PandeyFurniture.Persistence.Data;
using PandeyFurniture.Shared.Constants;

var database = $"MSM_Messaging_Test_{Guid.NewGuid():N}";
var artifactDirectory = Path.GetFullPath(Path.Combine("..", "..", "test-results", "messaging-fixture"));
Directory.CreateDirectory(artifactDirectory);
var tokenPath = Path.Combine(artifactDirectory, "tokens.json");
var stopPath = Path.Combine(artifactDirectory, "stop");
var builder = WebApplication.CreateBuilder(args);
builder.Logging.SetMinimumLevel(LogLevel.Warning);
var secret = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
builder.Configuration["ApiSettings:Secret"] = secret;
builder.Services.AddJwtAuthentication(builder.Configuration);
builder.Services.AddAuthorization();
builder.Services.AddSignalR();
builder.Services.AddMessagingRateLimits();
builder.Services.AddHttpContextAccessor();
builder.Services.AddMediatR(config => config.RegisterServicesFromAssemblyContaining<ListChatsQuery>());
builder.Services.AddScoped<ICurrentUserService, CurrentUserService>();
builder.Services.AddScoped<IDirectMessagingRepository, DirectMessagingRepository>();
builder.Services.AddScoped<ISlambookRepository, SlambookRepository>();
builder.Services.AddScoped<SendChatValidator>();
builder.Services.AddControllers().AddApplicationPart(typeof(MessagingController).Assembly);
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer($"Server=localhost;Database={database};Integrated Security=true;TrustServerCertificate=true;Connect Timeout=5"));
var app = builder.Build();
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();
app.MapControllers();
app.MapHub<MessagingHub>(MessagingHub.Path, options => options.CloseOnAuthenticationExpiration = true);
app.MapGet("/ready", () => Results.Ok());
app.Urls.Add("http://127.0.0.1:47381");

await using var scope = app.Services.CreateAsyncScope();
var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
try
{
    await db.Database.MigrateAsync();
    var users = new Dictionary<string, string>
    {
        ["alice"] = "Alice Messaging", ["bob"] = "Bob Messaging", ["charlie"] = "Charlie Messaging",
        ["browser-alice"] = "Alice Browser", ["browser-bob"] = "Bob Browser",
        ["blocked"] = "Blocked Messaging", ["chat-admin"] = "Chat Admin"
    };
    for (var index = 0; index < 21; index++)
        users.Add($"page-{index:00}", $"Page Fixture {index:00}");

    db.Users.AddRange(users.Select(user => new ApplicationUser
    {
        Id = user.Key, FullName = user.Value, UserNameSlug = user.Key, IsActive = true
    }));
    db.Set<SlambookBlock>().Add(new SlambookBlock { UserId = "blocked", BlockedUserId = "alice" });
    db.UserFollowings.Add(new global::Domain.UserFollowing { ObserverId = "page-06", TargetId = "page-07" });
    await db.SaveChangesAsync();

    var tokens = users.Keys.ToDictionary(id => id, id => new JwtSecurityTokenHandler().WriteToken(
        new JwtSecurityToken(claims: [
                new Claim(ClaimTypes.NameIdentifier, id),
                new Claim(ClaimTypes.Role, id == "chat-admin" ? Roles.Admin : "User")
            ],
            expires: DateTime.UtcNow.AddMinutes(15),
            signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
                SecurityAlgorithms.HmacSha256))));
    await File.WriteAllTextAsync(tokenPath, JsonSerializer.Serialize(tokens));
    await app.StartAsync();
    Console.WriteLine("Messaging fixture is ready on port 47381.");
    using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(8));
    while (!File.Exists(stopPath))
        await Task.Delay(200, timeout.Token);
    await app.StopAsync();
}
finally
{
    if (File.Exists(tokenPath)) File.Delete(tokenPath);
    if (File.Exists(stopPath)) File.Delete(stopPath);
    await db.Database.EnsureDeletedAsync();
}
