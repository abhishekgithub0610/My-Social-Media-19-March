using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using PandeyFurniture.Domain.Entities;
using PandeyFurniture.Persistence.Data;

const string catalog = "MSM_ProfileAbout_E2E_20261203_B92E";
const string migration = "20261202000100_AddProfileAbout";
var connection = new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
if (connection.DataSource != "localhost" || connection.InitialCatalog != catalog ||
    !connection.IntegratedSecurity || connection.AttachDBFilename.Length != 0)
    throw new InvalidOperationException("Unexpected SQL connection target.");

var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(connection.ConnectionString).Options;
await using var db = new ApplicationDbContext(options);
var sql = (SqlConnection)db.Database.GetDbConnection();
if (args[0] == "create")
{
    var master = new SqlConnectionStringBuilder(connection.ConnectionString) { InitialCatalog = "master" };
    await using var server = new SqlConnection(master.ConnectionString);
    await Verify(server, "master");
    await using var create = server.CreateCommand();
    create.CommandText = """
        IF DB_ID(N'MSM_ProfileAbout_E2E_20261203_B92E') IS NOT NULL THROW 50000, 'Database already exists', 1;
        CREATE DATABASE [MSM_ProfileAbout_E2E_20261203_B92E];
        """;
    await create.ExecuteNonQueryAsync();
}
await Verify(sql, catalog);
if (args[0] is "create" or "verify") return;
if (args[0] == "migrate")
{
    await db.Database.MigrateAsync(migration);
    if (!(await db.Database.GetAppliedMigrationsAsync()).Contains(migration)) throw new Exception("Migration missing.");
    Console.WriteLine("Applied and verified About migration on dedicated SQL database.");
    return;
}

var ids = new[]
{
    "50000000-0000-4000-8000-000000000001",
    "50000000-0000-4000-8000-000000000002"
};
if (args[0] == "cleanup")
{
    await using var cleanup = await db.Database.BeginTransactionAsync();
    var existing = await db.Users.Where(user => ids.Contains(user.Id) && user.Email.EndsWith("@profile-about-e2e.test")).ToListAsync();
    var fixtureIds = existing.Select(user => user.Id).ToArray();
    await db.RefreshTokens.Where(token => fixtureIds.Contains(token.UserId)).ExecuteDeleteAsync();
    await db.SecurityEvents.Where(entry => fixtureIds.Contains(entry.UserId)).ExecuteDeleteAsync();
    db.Users.RemoveRange(existing);
    await db.SaveChangesAsync();
    await cleanup.CommitAsync();
    Console.WriteLine($"Removed {existing.Count} dedicated test accounts and their dependent fixtures.");
    return;
}
if (args[0] != "seed") throw new Exception("Unknown fixture command.");
var password = Environment.GetEnvironmentVariable("MSM_PROFILE_ABOUT_PASSWORD") ?? throw new Exception("Missing ephemeral password.");
foreach (var (id, alias) in ids.Zip(new[] { "alpha", "beta" }))
{
    var email = alias + "@profile-about-e2e.test";
    var user = new ApplicationUser
    {
        Id = id, FullName = "About " + alias, UserName = email, Email = email, UserNameSlug = "about-e2e-" + alias,
        NormalizedUserName = email.ToUpperInvariant(), NormalizedEmail = email.ToUpperInvariant(),
        EmailConfirmed = true, SecurityStamp = Guid.NewGuid().ToString(), IsActive = true,
        InterestsCompletedAtUtc = DateTime.UtcNow
    };
    user.PasswordHash = new PasswordHasher<ApplicationUser>().HashPassword(user, password);
    db.Users.Add(user);
}
await db.SaveChangesAsync();

static async Task Verify(SqlConnection sql, string expectedDatabase)
{
    await sql.OpenAsync();
    await using var command = sql.CreateCommand();
    command.CommandText = "SELECT CAST(SERVERPROPERTY('ServerName') AS nvarchar(128)), DB_NAME()";
    await using var reader = await command.ExecuteReaderAsync();
    if (!await reader.ReadAsync() || reader.GetString(0) != "Damru" || reader.GetString(1) != expectedDatabase)
        throw new InvalidOperationException("Unexpected connected SQL server or database.");
}
