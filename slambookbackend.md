# Slambook backend

The authenticated endpoints are under `/api/slambook`. Successful and domain-error responses use the existing API envelope. Slambook IDs and question IDs are UUIDs, while user IDs refer to `AspNetUsers.Id`.

| Method and path | Request or behavior |
| --- | --- |
| `GET /books` | Lists owned books with `page` and `size`. |
| `POST /books`, `PUT /books/{id}` | Accepts `title`, `description`, `status` and ordered `questions`. Updates also require the returned `version`. |
| `GET /eligible-recipients` | Supports `q`, `page`, and `size`. Requires both directions in `UserFollowings`, and no Slambook block or recipient opt-out. |
| `POST /invitations` | Accepts `bookId`, `recipientIds`, and an optional `message`. Pass a UUID `Idempotency-Key` header. Returns invitation IDs. Batches are atomic. Pending and completed invitations prevent duplicate sends. A recent decline also prevents an immediate repeat invitation. |
| `GET /invitations` | Supports `direction` (`all`, `sent`, or `received`), `status`, `q`, `page`, and `size`. Use `status=completed` to browse memories. |
| `GET /invitations/{id}` | Returns the question snapshot and answers permitted for the caller. |
| `PUT /invitations/{id}/draft`, `POST /invitations/{id}/submit` | Accepts `answers` keyed by question ID and the latest `version`. Text, single choice, and rating use strings. Multiple choice uses a string array. |
| `POST /invitations/{id}/cancel`, `POST /invitations/{id}/decline` | Accepts `version`. Cancellation is sender-only and decline is recipient-only. |
| `GET /privacy`, `PUT /privacy` | Read the preference and blocked list, or update `acceptInvitations`. Users accept invitations by default. Opting out prevents new invitations. |
| `PUT /privacy/blocks/{userId}`, `DELETE /privacy/blocks/{userId}` | Block or unblock a user for Slambook. Blocking closes pending invitations in either direction and clears their drafts. Completed memories remain available to their participants. |

Lists return `items` and `hasMore`. Pages are one-based and `size` is capped at 50. A question has `id`, `prompt`, `type`, `required`, and `options`. Accepted types are `short`, `long`, `single`, `multiple`, and `rating`. Books have `draft` and `ready` states. Invitations have `pending`, `completed`, `declined`, and `cancelled` states.

A successful send snapshots the title, description, and questions and writes the existing notification feed record in the same SQL transaction. Keep the original idempotency key when retrying the identical batch. A completed response can safely replay the same submission. A 409 means the current resource state or idempotency key conflicts with the request. Fetch the current invitation or book before retrying an edit.

Review the generated EF migration against the intended database before applying it. The November 25 SQL backup is a schema reference. Run `dotnet test MySocialMedia.Tests -c Release` for validation and model tests. End-to-end testing requires a development SQL Server database and two authenticated accounts with mutual follows.

## New backend files

Paths are relative to the .NET API repository. The EF migration and its generated designer are included.

### `MySocialMedia.Domain/Entities/Slambook.cs`

````csharp
namespace MySocialMedia.Domain.Entities;

public enum SlambookStatus
{
    Draft,
    Ready
}

public enum SlambookInvitationStatus
{
    Pending,
    Completed,
    Declined,
    Cancelled
}

public sealed class SlambookBook
{
    public Guid Id { get; set; }
    public required string OwnerId { get; set; }
    public required string Title { get; set; }
    public string Description { get; set; } = "";
    public SlambookStatus Status { get; set; }
    public int QuestionVersion { get; set; } = 1;
    public required string QuestionsJson { get; set; }
    public DateTime UpdatedAt { get; set; }
    public byte[] RowVersion { get; set; } = [];
}

public sealed class SlambookInvitation
{
    public Guid Id { get; set; }
    public Guid BookId { get; set; }
    public required string SenderId { get; set; }
    public required string RecipientId { get; set; }
    public string Message { get; set; } = "";
    public required string SnapshotTitle { get; set; }
    public int QuestionCount { get; set; }
    public string SnapshotDescription { get; set; } = "";
    public int QuestionVersion { get; set; }
    public required string QuestionsJson { get; set; }
    public string? AnswersJson { get; set; }
    public SlambookInvitationStatus Status { get; set; }
    public DateTime SentAt { get; set; }
    public DateTime? DraftSavedAt { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public byte[] RowVersion { get; set; } = [];
}
````


### `MySocialMedia.Domain/Entities/SlambookPrivacy.cs`

````csharp
namespace MySocialMedia.Domain.Entities;

public sealed class SlambookPreference
{
    public required string UserId { get; set; }
    public bool AcceptInvitations { get; set; }
}

public sealed class SlambookBlock
{
    public required string UserId { get; set; }
    public required string BlockedUserId { get; set; }
}

public sealed class SlambookSendReceipt
{
    public Guid Id { get; set; }
    public required string SenderId { get; set; }
    public required string Key { get; set; }
    public required string RequestHash { get; set; }
    public required string InvitationIdsJson { get; set; }
}
````


### `MySocialMedia.Application/Features/Slambook/Contracts.cs`

````csharp
using System.Text.Json;
using MediatR;
using MySocialMedia.Application.Interfaces.Services;
using PandeyFurniture.Shared.Responses;

namespace MySocialMedia.Application.Features.Slambook;

public sealed record Question(Guid Id, string Prompt, string Type, bool Required, string[] Options);
public sealed record BookInput(string Title, string? Description, string Status, Question[] Questions, string? Version);
public sealed record SendInput(Guid BookId, string[] RecipientIds, string? Message);
public sealed record AnswerInput(Dictionary<Guid, JsonElement> Answers, string Version);
public sealed record PreferenceInput(bool AcceptInvitations);
public sealed record Person(string Id, string Name, string? Avatar);
public sealed record BookDto(Guid Id, string OwnerId, string Title, string Description, string Status,
    Question[] Questions, int QuestionVersion, string Version);
public sealed record InvitationDto(Guid Id, Guid BookId, Person Sender, Person Recipient, string Title,
    string Description, string Message, string Status, DateTime SentAt, DateTime? SubmittedAt,
    DateTime? DraftSavedAt, int QuestionCount, int QuestionVersion, Question[]? Questions,
    Dictionary<Guid, JsonElement>? Answers, string Version);
public sealed record PageResult<T>(IReadOnlyList<T> Items, bool HasMore);
public sealed record PrivacyDto(bool AcceptInvitations, IReadOnlyList<Person> Blocked);

public sealed record SlambookResult<T>(int Status, ApiResponseResult<T> Body)
{
    public static SlambookResult<T> Success(T result, int status = 200) =>
        new(status, ApiResponseResult<T>.Success(result));

    public static SlambookResult<T> Fail(int status, string code, string message) =>
        new(status, ApiResponseResult<T>.Fail(new ApiError(code, message)));
}

public interface ISlambookRepository
{
    Task<SlambookResult<T>> Read<T>(string actor, SlambookQuery<T> query, CancellationToken ct);
    Task<SlambookResult<T>> Write<T>(string actor, SlambookCommand<T> command, CancellationToken ct);
}

public abstract record SlambookQuery<T> : IRequest<SlambookResult<T>>;
public abstract record SlambookCommand<T> : IRequest<SlambookResult<T>>;
public sealed record ListBooks(int Page, int Size) : SlambookQuery<PageResult<BookDto>>;
public sealed record ListRecipients(string? Search, int Page, int Size) : SlambookQuery<PageResult<Person>>;
public sealed record ListInvitations(string? Direction, string? Status, string? Search, int Page, int Size)
    : SlambookQuery<PageResult<InvitationDto>>;
public sealed record GetInvitation(Guid Id) : SlambookQuery<InvitationDto>;
public sealed record GetPrivacy : SlambookQuery<PrivacyDto>;
public sealed record SaveBook(Guid? Id, BookInput Input) : SlambookCommand<BookDto>;
public sealed record SendInvitations(SendInput Input, string Key) : SlambookCommand<Guid[]>;
public sealed record SaveAnswers(Guid Id, AnswerInput Input, bool Submit) : SlambookCommand<InvitationDto>;
public sealed record CloseInvitation(Guid Id, bool Decline, string Version) : SlambookCommand<InvitationDto>;
public sealed record SetPreference(bool AcceptInvitations) : SlambookCommand<bool>;
public sealed record SetBlock(string SenderId, bool Block) : SlambookCommand<bool>;

public sealed class SlambookHandler(ISlambookRepository repository, IUserAccessor user) :
    IRequestHandler<ListBooks, SlambookResult<PageResult<BookDto>>>,
    IRequestHandler<ListRecipients, SlambookResult<PageResult<Person>>>,
    IRequestHandler<ListInvitations, SlambookResult<PageResult<InvitationDto>>>,
    IRequestHandler<GetInvitation, SlambookResult<InvitationDto>>,
    IRequestHandler<GetPrivacy, SlambookResult<PrivacyDto>>,
    IRequestHandler<SaveBook, SlambookResult<BookDto>>,
    IRequestHandler<SendInvitations, SlambookResult<Guid[]>>,
    IRequestHandler<SaveAnswers, SlambookResult<InvitationDto>>,
    IRequestHandler<CloseInvitation, SlambookResult<InvitationDto>>,
    IRequestHandler<SetPreference, SlambookResult<bool>>,
    IRequestHandler<SetBlock, SlambookResult<bool>>
{
    private string Actor => user.GetUserId().ToString();

    public Task<SlambookResult<PageResult<BookDto>>> Handle(ListBooks request, CancellationToken ct) =>
        repository.Read(Actor, request, ct);
    public Task<SlambookResult<PageResult<Person>>> Handle(ListRecipients request, CancellationToken ct) =>
        repository.Read(Actor, request, ct);
    public Task<SlambookResult<PageResult<InvitationDto>>> Handle(ListInvitations request, CancellationToken ct) =>
        repository.Read(Actor, request, ct);
    public Task<SlambookResult<InvitationDto>> Handle(GetInvitation request, CancellationToken ct) =>
        repository.Read(Actor, request, ct);
    public Task<SlambookResult<PrivacyDto>> Handle(GetPrivacy request, CancellationToken ct) =>
        repository.Read(Actor, request, ct);
    public Task<SlambookResult<BookDto>> Handle(SaveBook request, CancellationToken ct) =>
        Rules.Book(request.Input) is { } error
            ? Task.FromResult(SlambookResult<BookDto>.Fail(400, "Slambook.Validation", error))
            : repository.Write(Actor, request, ct);
    public Task<SlambookResult<Guid[]>> Handle(SendInvitations request, CancellationToken ct) =>
        Rules.Send(request.Input, request.Key) is { } error
            ? Task.FromResult(SlambookResult<Guid[]>.Fail(400, "Slambook.Validation", error))
            : repository.Write(Actor, request, ct);
    public Task<SlambookResult<InvitationDto>> Handle(SaveAnswers request, CancellationToken ct) =>
        repository.Write(Actor, request, ct);
    public Task<SlambookResult<InvitationDto>> Handle(CloseInvitation request, CancellationToken ct) =>
        repository.Write(Actor, request, ct);
    public Task<SlambookResult<bool>> Handle(SetPreference request, CancellationToken ct) =>
        repository.Write(Actor, request, ct);
    public Task<SlambookResult<bool>> Handle(SetBlock request, CancellationToken ct) =>
        repository.Write(Actor, request, ct);
}
````


### `MySocialMedia.Application/Features/Slambook/Rules.cs`

````csharp
using System.Text.Json;

namespace MySocialMedia.Application.Features.Slambook;

public static class Rules
{
    public static string? Book(BookInput input)
    {
        if (string.IsNullOrWhiteSpace(input.Title) || input.Title.Length > 100 ||
            input.Description?.Length > 500 || input.Status is not ("draft" or "ready"))
            return "Provide a title up to 100 characters, a description up to 500, and a valid status.";
        if (input.Questions is null || input.Questions.Length > 30 ||
            input.Status == "ready" && input.Questions.Length == 0)
            return "A ready slambook must have between 1 and 30 questions.";
        var ids = new HashSet<Guid>();
        foreach (var question in input.Questions)
        {
            if (question is null || question.Id == Guid.Empty || !ids.Add(question.Id) ||
                question.Prompt is null || question.Prompt.Length > 250 ||
                question.Type is not ("short" or "long" or "single" or "multiple" or "rating") ||
                question.Options is null || question.Options.Length > 12 ||
                question.Options.Any(option => option is null || option.Length > 100))
                return "One or more questions are invalid.";
            if (input.Status != "ready") continue;
            if (string.IsNullOrWhiteSpace(question.Prompt))
                return "Ready questions need a prompt.";
            if (question.Type is "single" or "multiple" &&
                (question.Options.Length < 2 || question.Options.Any(string.IsNullOrWhiteSpace) ||
                 question.Options.Select(option => option.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() != question.Options.Length))
                return "Choice questions need at least two distinct choices.";
        }
        return null;
    }

    public static string? Send(SendInput input, string key) =>
        input.BookId == Guid.Empty || input.RecipientIds is not { Length: >= 1 and <= 10 } ||
        input.RecipientIds.Any(id => string.IsNullOrWhiteSpace(id) || id.Length > 450) ||
        input.Message?.Length > 500 || !Guid.TryParseExact(key, "D", out _)
            ? "Provide a book, 1 to 10 recipient IDs, and a UUID Idempotency-Key. Messages can be up to 500 characters."
            : null;

    public static string? Answers(Question[] questions, Dictionary<Guid, JsonElement> answers, bool submit)
    {
        if (answers is null || answers.Count > questions.Length ||
            answers.Keys.Except(questions.Select(question => question.Id)).Any())
            return "Answers must belong to the invitation's questions.";
        foreach (var question in questions)
        {
            if (!answers.TryGetValue(question.Id, out var value))
            {
                if (submit && question.Required) return "Complete all required questions.";
                continue;
            }
            bool empty;
            bool valid;
            if (question.Type == "multiple" && value.ValueKind == JsonValueKind.Array)
            {
                var choices = value.EnumerateArray().ToArray();
                empty = choices.Length == 0;
                valid = choices.Length <= question.Options.Length &&
                    choices.All(choice => choice.ValueKind == JsonValueKind.String && question.Options.Contains(choice.GetString())) &&
                    choices.Select(choice => choice.GetRawText()).Distinct().Count() == choices.Length;
            }
            else if (question.Type != "multiple" && value.ValueKind == JsonValueKind.String)
            {
                var text = value.GetString()!;
                empty = string.IsNullOrWhiteSpace(text);
                valid = empty || question.Type switch
                {
                    "short" => text.Length <= 250,
                    "long" => text.Length <= 4000,
                    "single" => question.Options.Contains(text),
                    "rating" => text is "1" or "2" or "3" or "4" or "5",
                    _ => false
                };
            }
            else
            {
                return "An answer does not match its question type.";
            }
            if (!valid) return "An answer does not match its question type.";
            if (submit && empty && question.Required) return "Complete all required questions.";
        }
        return null;
    }
}
````


### `MySocialMedia.Persistence/Data/SlambookModel.cs`

````csharp
using Microsoft.EntityFrameworkCore;
using MySocialMedia.Domain.Entities;
using PandeyFurniture.Domain.Entities;

namespace PandeyFurniture.Persistence.Data;

internal static class SlambookModel
{
    public static void Configure(ModelBuilder builder)
    {
        builder.Entity<SlambookBook>(entity =>
        {
            entity.ToTable("SlambookBooks", table =>
            {
                table.HasCheckConstraint("CK_SlambookBooks_Questions", "ISJSON([QuestionsJson]) = 1");
                table.HasCheckConstraint("CK_SlambookBooks_Status", "[Status] IN (0, 1)");
            });
            entity.Property(x => x.Title).HasMaxLength(100);
            entity.Property(x => x.Description).HasMaxLength(500);
            entity.Property(x => x.RowVersion).IsRowVersion();
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.OwnerId, x.UpdatedAt, x.Id });
            entity.HasAlternateKey(x => new { x.Id, x.OwnerId });
        });
        builder.Entity<SlambookInvitation>(entity =>
        {
            entity.ToTable("SlambookInvitations", table =>
            {
                table.HasCheckConstraint("CK_SlambookInvitations_Participants", "[SenderId] <> [RecipientId]");
                table.HasCheckConstraint("CK_SlambookInvitations_Questions", "ISJSON([QuestionsJson]) = 1");
                table.HasCheckConstraint("CK_SlambookInvitations_Answers", "[AnswersJson] IS NULL OR ISJSON([AnswersJson]) = 1");
                table.HasCheckConstraint("CK_SlambookInvitations_Status",
                    "([Status] = 0 AND [SubmittedAt] IS NULL) OR " +
                    "([Status] = 1 AND [SubmittedAt] IS NOT NULL AND [AnswersJson] IS NOT NULL AND [DraftSavedAt] IS NULL) OR " +
                    "([Status] IN (2, 3) AND [SubmittedAt] IS NULL AND [AnswersJson] IS NULL AND [DraftSavedAt] IS NULL)");
            });
            entity.Property(x => x.Message).HasMaxLength(500);
            entity.Property(x => x.SnapshotTitle).HasMaxLength(100);
            entity.Property(x => x.SnapshotDescription).HasMaxLength(500);
            entity.Property(x => x.RowVersion).IsRowVersion();
            entity.HasOne<SlambookBook>().WithMany()
                .HasForeignKey(x => new { x.BookId, x.SenderId })
                .HasPrincipalKey(x => new { x.Id, x.OwnerId }).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.RecipientId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.BookId, x.RecipientId }).IsUnique().HasFilter("[Status] IN (0, 1)");
            entity.HasIndex(x => new { x.RecipientId, x.SentAt, x.Id });
            entity.HasIndex(x => new { x.SenderId, x.SentAt, x.Id });
        });
        builder.Entity<SlambookPreference>(entity =>
        {
            entity.ToTable("SlambookPreferences");
            entity.HasKey(x => x.UserId);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<SlambookBlock>(entity =>
        {
            entity.ToTable("SlambookBlocks", table =>
                table.HasCheckConstraint("CK_SlambookBlocks_Users", "[UserId] <> [BlockedUserId]"));
            // The schema uses nvarchar(450) user IDs. Use a nonclustered composite key.
            entity.HasKey(x => new { x.UserId, x.BlockedUserId }).IsClustered(false);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.BlockedUserId).OnDelete(DeleteBehavior.NoAction);
        });
        builder.Entity<SlambookSendReceipt>(entity =>
        {
            entity.ToTable("SlambookSendReceipts");
            entity.Property(x => x.Key).HasMaxLength(36).IsUnicode(false);
            entity.Property(x => x.RequestHash).HasMaxLength(64).IsUnicode(false);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => new { x.SenderId, x.Key }).IsUnique();
        });
    }
}
````


### `MySocialMedia.Persistence/Repositories/SlambookRepository.cs`

````csharp
using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MySocialMedia.Application.Features.Slambook;
using MySocialMedia.Domain.Entities;
using MySocialMedia.Domain.Enums;
using PandeyFurniture.Persistence.Data;

namespace MySocialMedia.Persistence.Repositories;

public sealed class SlambookRepository(ApplicationDbContext db) : ISlambookRepository
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private DbSet<SlambookBook> Books => db.Set<SlambookBook>();
    private DbSet<SlambookInvitation> Invitations => db.Set<SlambookInvitation>();
    private DbSet<SlambookPreference> Preferences => db.Set<SlambookPreference>();
    private DbSet<SlambookBlock> Blocks => db.Set<SlambookBlock>();
    private DbSet<SlambookSendReceipt> Receipts => db.Set<SlambookSendReceipt>();

    public async Task<SlambookResult<T>> Read<T>(string actor, SlambookQuery<T> query, CancellationToken ct)
    {
        object result = (object)query switch
        {
            ListBooks request => await ReadBooks(actor, request, ct),
            ListRecipients request => await ReadRecipients(actor, request, ct),
            ListInvitations request => await ReadInvitations(actor, request, ct),
            GetInvitation request => await Detail(actor, request.Id, ct),
            GetPrivacy => await Privacy(actor, ct),
            _ => throw new InvalidOperationException("Unknown Slambook query.")
        };
        return (SlambookResult<T>)result;
    }

    public async Task<SlambookResult<T>> Write<T>(string actor, SlambookCommand<T> command, CancellationToken ct)
    {
        // Serialize operations that depend on current eligibility, invitation status or privacy.
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            object result = (object)command switch
            {
                SaveBook request => await UpsertBook(actor, request, ct),
                SendInvitations request => await Send(actor, request, ct),
                SaveAnswers request => await Answer(actor, request, ct),
                CloseInvitation request => await Close(actor, request, ct),
                SetPreference request => await Preference(actor, request.AcceptInvitations, ct),
                SetBlock request => await Block(actor, request, ct),
                _ => throw new InvalidOperationException("Unknown Slambook command.")
            };
            await transaction.CommitAsync(ct);
            return (SlambookResult<T>)result;
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict<T>();
        }
        catch (Exception error) when (SqlConflict(error))
        {
            return Conflict<T>();
        }
    }

    private static bool SqlConflict(Exception error) => error switch
    {
        Microsoft.Data.SqlClient.SqlException sql => sql.Number is 1205 or 2601 or 2627,
        DbUpdateException { InnerException: { } inner } => SqlConflict(inner),
        _ => false
    };

    private async Task<SlambookResult<PageResult<BookDto>>> ReadBooks(string actor, ListBooks request, CancellationToken ct)
    {
        if (!ValidPage(request.Page, request.Size)) return Invalid<PageResult<BookDto>>("Invalid page.");
        var list = await Books.AsNoTracking().Where(x => x.OwnerId == actor)
            .OrderByDescending(x => x.UpdatedAt).ThenBy(x => x.Id)
            .Skip(Offset(request.Page, request.Size)).Take(request.Size + 1).ToListAsync(ct);
        return OkPage(list.Select(BookDto).ToArray(), request.Size);
    }

    private async Task<SlambookResult<PageResult<Person>>> ReadRecipients(string actor, ListRecipients request, CancellationToken ct)
    {
        if (!ValidPage(request.Page, request.Size) || request.Search?.Length > 100)
            return Invalid<PageResult<Person>>("Invalid search or page.");
        var candidates = Eligible(actor);
        if (request.Search?.Trim() is { Length: > 0 } term)
            candidates = candidates.Where(x => x.FullName.Contains(term));
        var list = await candidates.OrderBy(x => x.FullName).ThenBy(x => x.Id)
            .Skip(Offset(request.Page, request.Size)).Take(request.Size + 1)
            .Select(x => new Person(x.Id, x.FullName, x.ProfilePicture)).ToListAsync(ct);
        return OkPage(list.Select(WithAvatar).ToArray(), request.Size);
    }

    private IQueryable<PandeyFurniture.Domain.Entities.ApplicationUser> Eligible(string actor) =>
        db.Users.AsNoTracking().Where(user => user.Id != actor &&
            db.UserFollowings.Any(f => f.ObserverId == actor && f.TargetId == user.Id) &&
            db.UserFollowings.Any(f => f.ObserverId == user.Id && f.TargetId == actor) &&
            !Preferences.Any(p => p.UserId == user.Id && !p.AcceptInvitations) &&
            !Blocks.Any(b => b.UserId == user.Id && b.BlockedUserId == actor ||
                             b.UserId == actor && b.BlockedUserId == user.Id));

    private async Task<SlambookResult<PageResult<InvitationDto>>> ReadInvitations(string actor, ListInvitations request, CancellationToken ct)
    {
        if (!ValidPage(request.Page, request.Size) || request.Search?.Length > 100 ||
            request.Direction is not (null or "sent" or "received" or "all"))
            return Invalid<PageResult<InvitationDto>>("Invalid search, direction or page.");
        var items = Invitations.AsNoTracking().Where(x => x.SenderId == actor || x.RecipientId == actor);
        if (request.Direction == "sent") items = items.Where(x => x.SenderId == actor);
        if (request.Direction == "received") items = items.Where(x => x.RecipientId == actor);
        if (request.Status is { } status)
        {
            if (!Enum.TryParse<SlambookInvitationStatus>(status, true, out var parsed) ||
                !string.Equals(status, parsed.ToString(), StringComparison.OrdinalIgnoreCase))
                return Invalid<PageResult<InvitationDto>>("Invalid invitation status.");
            items = items.Where(x => x.Status == parsed);
        }
        if (request.Search?.Trim() is { Length: > 0 } term)
            items = items.Where(x => x.SnapshotTitle.Contains(term) || db.Users.Any(user =>
                user.Id == (x.SenderId == actor ? x.RecipientId : x.SenderId) && user.FullName.Contains(term)));
        var list = await items.OrderByDescending(x => x.SentAt).ThenBy(x => x.Id)
            .Skip(Offset(request.Page, request.Size)).Take(request.Size + 1)
            .Select(x => new SlambookInvitation
            {
                Id = x.Id, BookId = x.BookId, SenderId = x.SenderId, RecipientId = x.RecipientId,
                Message = x.Message, SnapshotTitle = x.SnapshotTitle, SnapshotDescription = x.SnapshotDescription,
                QuestionCount = x.QuestionCount, QuestionVersion = x.QuestionVersion, QuestionsJson = "[]",
                Status = x.Status, SentAt = x.SentAt, SubmittedAt = x.SubmittedAt, DraftSavedAt = x.DraftSavedAt,
                RowVersion = x.RowVersion
            }).ToListAsync(ct);
        var people = await People(list, ct);
        return OkPage(list.Select(x => InvitationDto(x, actor, people, false)).ToArray(), request.Size);
    }

    private async Task<SlambookResult<InvitationDto>> Detail(string actor, Guid id, CancellationToken ct)
    {
        var item = await Invitations.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id &&
            (x.SenderId == actor || x.RecipientId == actor), ct);
        return item is null ? Missing<InvitationDto>() : await Full(item, actor, ct);
    }

    private async Task<SlambookResult<BookDto>> UpsertBook(string actor, SaveBook request, CancellationToken ct)
    {
        var input = request.Input;
        var questions = input.Questions.Select(q => q with
        {
            Prompt = q.Prompt.Trim(),
            Options = q.Options.Select(option => option.Trim()).ToArray()
        }).ToArray();
        var json = JsonSerializer.Serialize(questions, Json);
        var book = request.Id.HasValue
            ? await Books.SingleOrDefaultAsync(x => x.Id == request.Id && x.OwnerId == actor, ct)
            : new SlambookBook { Id = Guid.NewGuid(), OwnerId = actor, Title = "", QuestionsJson = json };
        if (book is null) return Missing<BookDto>();
        if (request.Id.HasValue && !Matches(book.RowVersion, input.Version)) return Conflict<BookDto>();
        if (!request.Id.HasValue) Books.Add(book);
        if (book.QuestionsJson != json) book.QuestionVersion++;
        book.QuestionsJson = json;
        book.Title = input.Title.Trim();
        book.Description = input.Description?.Trim() ?? "";
        book.Status = input.Status == "ready" ? SlambookStatus.Ready : SlambookStatus.Draft;
        book.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return SlambookResult<BookDto>.Success(BookDto(book), request.Id.HasValue ? 200 : 201);
    }

    private async Task<SlambookResult<Guid[]>> Send(string actor, SendInvitations request, CancellationToken ct)
    {
        var input = request.Input;
        var recipients = input.RecipientIds.Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase).ToArray();
        var message = input.Message?.Trim() ?? "";
        var key = Guid.Parse(request.Key).ToString("D");
        var hash = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new
        {
            input.BookId, Recipients = recipients.Select(x => x.ToUpperInvariant()).ToArray(), Message = message
        }, Json)));
        var receipt = await Receipts.AsNoTracking().SingleOrDefaultAsync(x => x.SenderId == actor && x.Key == key, ct);
        if (receipt is not null)
            return receipt.RequestHash == hash
                ? SlambookResult<Guid[]>.Success(Decode<Guid[]>(receipt.InvitationIdsJson))
                : Conflict<Guid[]>();

        var book = await Books.SingleOrDefaultAsync(x => x.Id == input.BookId && x.OwnerId == actor, ct);
        if (book is null) return Missing<Guid[]>();
        if (book.Status != SlambookStatus.Ready) return Invalid<Guid[]>("Only ready slambooks can be sent.");
        var eligible = await Eligible(actor).Where(x => recipients.Contains(x.Id)).Select(x => x.Id).ToListAsync(ct);
        if (eligible.Count != recipients.Length) return Invalid<Guid[]>("One or more selected recipients are ineligible.");
        var now = DateTime.UtcNow;
        if (await Invitations.AnyAsync(x => x.BookId == book.Id && eligible.Contains(x.RecipientId) &&
            (x.Status == SlambookInvitationStatus.Pending || x.Status == SlambookInvitationStatus.Completed ||
             x.Status == SlambookInvitationStatus.Declined && x.SentAt >= now.AddDays(-1)), ct))
            return Conflict<Guid[]>();

        if (await Invitations.CountAsync(x => x.SenderId == actor && x.SentAt >= now.AddDays(-1), ct) + eligible.Count > 50)
            return SlambookResult<Guid[]>.Fail(429, "Slambook.SendLimit", "The Slambook daily invitation limit was reached.");
        var questionCount = Decode<Question[]>(book.QuestionsJson).Length;
        var invites = eligible.Select(recipient => new SlambookInvitation
        {
            Id = Guid.NewGuid(), BookId = book.Id, SenderId = actor, RecipientId = recipient,
            Message = message, SnapshotTitle = book.Title, SnapshotDescription = book.Description,
            QuestionVersion = book.QuestionVersion, QuestionCount = questionCount, QuestionsJson = book.QuestionsJson, SentAt = now
        }).ToArray();
        Invitations.AddRange(invites);
        db.Notifications.AddRange(invites.Select(invite => new Notification
        {
            Id = Guid.NewGuid(), ActorId = actor, RecipientId = invite.RecipientId,
            Type = NotificationType.SlambookInvitation, CreatedAt = now
        }));
        var ids = invites.Select(invite => invite.Id).ToArray();
        Receipts.Add(new SlambookSendReceipt
        {
            Id = Guid.NewGuid(), SenderId = actor, Key = key, RequestHash = hash,
            InvitationIdsJson = JsonSerializer.Serialize(ids, Json)
        });
        await db.SaveChangesAsync(ct);
        return SlambookResult<Guid[]>.Success(ids, 201);
    }

    private async Task<SlambookResult<InvitationDto>> Answer(string actor, SaveAnswers request, CancellationToken ct)
    {
        var item = await Invitations.SingleOrDefaultAsync(x => x.Id == request.Id && x.RecipientId == actor, ct);
        if (item is null) return Missing<InvitationDto>();
        var error = Rules.Answers(Decode<Question[]>(item.QuestionsJson), request.Input.Answers, request.Submit);
        if (error is not null) return Invalid<InvitationDto>(error);
        var json = JsonSerializer.Serialize(request.Input.Answers.OrderBy(x => x.Key).ToDictionary(), Json);
        if (request.Submit && item.Status == SlambookInvitationStatus.Completed && item.AnswersJson == json)
            return await Full(item, actor, ct);
        if (item.Status != SlambookInvitationStatus.Pending || !Matches(item.RowVersion, request.Input.Version))
            return Conflict<InvitationDto>();

        item.AnswersJson = json;
        var now = DateTime.UtcNow;
        item.DraftSavedAt = request.Submit ? null : now;
        if (request.Submit)
        {
            item.Status = SlambookInvitationStatus.Completed;
            item.SubmittedAt = now;
        }
        await db.SaveChangesAsync(ct);
        return await Full(item, actor, ct);
    }

    private async Task<SlambookResult<InvitationDto>> Close(string actor, CloseInvitation request, CancellationToken ct)
    {
        var item = await Invitations.SingleOrDefaultAsync(x => x.Id == request.Id &&
            (request.Decline ? x.RecipientId == actor : x.SenderId == actor), ct);
        if (item is null) return Missing<InvitationDto>();
        var status = request.Decline ? SlambookInvitationStatus.Declined : SlambookInvitationStatus.Cancelled;
        if (item.Status == status) return await Full(item, actor, ct);
        if (item.Status != SlambookInvitationStatus.Pending || !Matches(item.RowVersion, request.Version))
            return Conflict<InvitationDto>();
        item.Status = status;
        item.AnswersJson = null;
        item.DraftSavedAt = null;
        await db.SaveChangesAsync(ct);
        return await Full(item, actor, ct);
    }

    private async Task<SlambookResult<PrivacyDto>> Privacy(string actor, CancellationToken ct)
    {
        var preference = await Preferences.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == actor, ct);
        var blocked = await (from block in Blocks.AsNoTracking()
            join user in db.Users.AsNoTracking() on block.BlockedUserId equals user.Id
            where block.UserId == actor
            orderby user.FullName, user.Id
            select new Person(user.Id, user.FullName, user.ProfilePicture)).ToListAsync(ct);
        return SlambookResult<PrivacyDto>.Success(new(preference?.AcceptInvitations ?? true,
            blocked.Select(WithAvatar).ToArray()));
    }

    private async Task<SlambookResult<bool>> Preference(string actor, bool accept, CancellationToken ct)
    {
        var preference = await Preferences.SingleOrDefaultAsync(x => x.UserId == actor, ct);
        if (preference is null) Preferences.Add(new SlambookPreference { UserId = actor, AcceptInvitations = accept });
        else preference.AcceptInvitations = accept;
        await db.SaveChangesAsync(ct);
        return SlambookResult<bool>.Success(accept);
    }

    private async Task<SlambookResult<bool>> Block(string actor, SetBlock request, CancellationToken ct)
    {
        var target = await db.Users.Where(user => user.Id == request.SenderId && user.Id != actor)
            .Select(user => user.Id).SingleOrDefaultAsync(ct);
        if (target is null) return Missing<bool>();
        var block = await Blocks.SingleOrDefaultAsync(x => x.UserId == actor && x.BlockedUserId == target, ct);
        if (block is null && request.Block)
        {
            Blocks.Add(new SlambookBlock { UserId = actor, BlockedUserId = target });
            var pending = await Invitations.Where(x => x.Status == SlambookInvitationStatus.Pending &&
                (x.RecipientId == actor && x.SenderId == target || x.SenderId == actor && x.RecipientId == target)).ToListAsync(ct);
            foreach (var invitation in pending)
            {
                invitation.Status = invitation.RecipientId == actor
                    ? SlambookInvitationStatus.Declined : SlambookInvitationStatus.Cancelled;
                invitation.AnswersJson = null;
                invitation.DraftSavedAt = null;
            }
        }
        if (block is not null && !request.Block) Blocks.Remove(block);
        await db.SaveChangesAsync(ct);
        return SlambookResult<bool>.Success(request.Block);
    }

    private async Task<Dictionary<string, Person>> People(IEnumerable<SlambookInvitation> items, CancellationToken ct)
    {
        var ids = items.SelectMany(x => new[] { x.SenderId, x.RecipientId }).Distinct().ToArray();
        var people = await db.Users.AsNoTracking().Where(x => ids.Contains(x.Id))
            .Select(x => new Person(x.Id, x.FullName, x.ProfilePicture)).ToListAsync(ct);
        return people.Select(WithAvatar).ToDictionary(x => x.Id, StringComparer.OrdinalIgnoreCase);
    }

    private async Task<SlambookResult<InvitationDto>> Full(SlambookInvitation item, string actor, CancellationToken ct) =>
        SlambookResult<InvitationDto>.Success(InvitationDto(item, actor, await People([item], ct), true));

    private static Person WithAvatar(Person person) => person with
    {
        Avatar = string.IsNullOrWhiteSpace(person.Avatar) ? null : $"/images/profile-picture/users/{Uri.EscapeDataString(person.Avatar)}"
    };

    private static InvitationDto InvitationDto(SlambookInvitation item, string actor, Dictionary<string, Person> people, bool detail)
    {
        var questions = detail ? Decode<Question[]>(item.QuestionsJson) : null;
        var recipient = item.RecipientId == actor;
        var answers = detail && (recipient || item.Status == SlambookInvitationStatus.Completed) && item.AnswersJson is { } json
            ? Decode<Dictionary<Guid, JsonElement>>(json) : null;
        return new(item.Id, item.BookId, people[item.SenderId], people[item.RecipientId],
            item.SnapshotTitle, item.SnapshotDescription, item.Message, item.Status.ToString().ToLowerInvariant(),
            Utc(item.SentAt), item.SubmittedAt is { } submitted ? Utc(submitted) : null,
            recipient && item.DraftSavedAt is { } draft ? Utc(draft) : null,
            item.QuestionCount, item.QuestionVersion, questions, answers, Convert.ToBase64String(item.RowVersion));
    }

    private static BookDto BookDto(SlambookBook book) => new(book.Id, book.OwnerId, book.Title, book.Description,
        book.Status.ToString().ToLowerInvariant(), Decode<Question[]>(book.QuestionsJson), book.QuestionVersion,
        Convert.ToBase64String(book.RowVersion));
    private static T Decode<T>(string json) => JsonSerializer.Deserialize<T>(json, Json)!;
    private static DateTime Utc(DateTime date) => DateTime.SpecifyKind(date, DateTimeKind.Utc);
    private static bool Matches(byte[] version, string? input) => Convert.ToBase64String(version) == input;
    private static bool ValidPage(int page, int size) => page is >= 1 and <= 10_000 && size is >= 1 and <= 50;
    private static int Offset(int page, int size) => (page - 1) * size;
    private static SlambookResult<PageResult<T>> OkPage<T>(T[] items, int size) =>
        SlambookResult<PageResult<T>>.Success(new(items.Take(size).ToArray(), items.Length > size));
    private static SlambookResult<T> Invalid<T>(string message) => SlambookResult<T>.Fail(400, "Slambook.Validation", message);
    private static SlambookResult<T> Missing<T>() => SlambookResult<T>.Fail(404, "Slambook.NotFound", "Slambook resource not found.");
    private static SlambookResult<T> Conflict<T>() => SlambookResult<T>.Fail(409, "Slambook.Conflict",
        "The operation conflicts with the current state. Refresh before retrying.");
}
````


### `MySocialMedia.Api/Controllers/SlambookController.cs`

````csharp
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MySocialMedia.Application.Features.Slambook;

namespace MySocialMedia.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/slambook")]
[RequestSizeLimit(1024 * 1024)]
public sealed class SlambookController : BaseApiController
{
    [HttpGet("books")]
    public async Task<IActionResult> Books(CancellationToken ct, int page = 1, int size = 20) =>
        Result(await Mediator.Send(new ListBooks(page, size), ct));

    [HttpPost("books")]
    public async Task<IActionResult> Create(BookInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new SaveBook(null, input), ct));

    [HttpPut("books/{id:guid}")]
    public async Task<IActionResult> Update(Guid id, BookInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new SaveBook(id, input), ct));

    [HttpGet("eligible-recipients")]
    public async Task<IActionResult> Recipients(CancellationToken ct, string? q = null, int page = 1, int size = 20) =>
        Result(await Mediator.Send(new ListRecipients(q, page, size), ct));

    [HttpGet("invitations")]
    public async Task<IActionResult> Invitations(CancellationToken ct, string? direction = null,
        string? status = null, string? q = null, int page = 1, int size = 20) =>
        Result(await Mediator.Send(new ListInvitations(direction, status, q, page, size), ct));

    [HttpGet("invitations/{id:guid}")]
    public async Task<IActionResult> Invitation(Guid id, CancellationToken ct) =>
        Result(await Mediator.Send(new GetInvitation(id), ct));

    [HttpPost("invitations")]
    [EnableRateLimiting("slambook-send")]
    public async Task<IActionResult> Send(SendInput input,
        [FromHeader(Name = "Idempotency-Key")] string? key, CancellationToken ct) =>
        Result(await Mediator.Send(new SendInvitations(input, key ?? ""), ct));

    [HttpPut("invitations/{id:guid}/draft")]
    public async Task<IActionResult> Draft(Guid id, AnswerInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new SaveAnswers(id, input, false), ct));

    [HttpPost("invitations/{id:guid}/submit")]
    public async Task<IActionResult> Submit(Guid id, AnswerInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new SaveAnswers(id, input, true), ct));

    [HttpPost("invitations/{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, VersionInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new CloseInvitation(id, false, input.Version), ct));

    [HttpPost("invitations/{id:guid}/decline")]
    public async Task<IActionResult> Decline(Guid id, VersionInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new CloseInvitation(id, true, input.Version), ct));

    [HttpGet("privacy")]
    public async Task<IActionResult> Privacy(CancellationToken ct) =>
        Result(await Mediator.Send(new GetPrivacy(), ct));

    [HttpPut("privacy")]
    public async Task<IActionResult> SetPrivacy(PreferenceInput input, CancellationToken ct) =>
        Result(await Mediator.Send(new SetPreference(input.AcceptInvitations), ct));

    [HttpPut("privacy/blocks/{userId}")]
    public async Task<IActionResult> Block(string userId, CancellationToken ct) =>
        Result(await Mediator.Send(new SetBlock(userId, true), ct));

    [HttpDelete("privacy/blocks/{userId}")]
    public async Task<IActionResult> Unblock(string userId, CancellationToken ct) =>
        Result(await Mediator.Send(new SetBlock(userId, false), ct));

    private IActionResult Result<T>(SlambookResult<T> result) => StatusCode(result.Status, result.Body);

    public sealed record VersionInput(string Version);
}
````


### `MySocialMedia.Persistence/Migrations/20261128151442_AddSlambook.cs`

````csharp
using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MySocialMedia.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSlambook : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SlambookBlocks",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    BlockedUserId = table.Column<string>(type: "nvarchar(450)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SlambookBlocks", x => new { x.UserId, x.BlockedUserId })
                        .Annotation("SqlServer:Clustered", false);
                    table.CheckConstraint("CK_SlambookBlocks_Users", "[UserId] <> [BlockedUserId]");
                    table.ForeignKey(
                        name: "FK_SlambookBlocks_AspNetUsers_BlockedUserId",
                        column: x => x.BlockedUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_SlambookBlocks_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "SlambookBooks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    QuestionVersion = table.Column<int>(type: "int", nullable: false),
                    QuestionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SlambookBooks", x => x.Id);
                    table.UniqueConstraint("AK_SlambookBooks_Id_OwnerId", x => new { x.Id, x.OwnerId });
                    table.CheckConstraint("CK_SlambookBooks_Questions", "ISJSON([QuestionsJson]) = 1");
                    table.CheckConstraint("CK_SlambookBooks_Status", "[Status] IN (0, 1)");
                    table.ForeignKey(
                        name: "FK_SlambookBooks_AspNetUsers_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "SlambookPreferences",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    AcceptInvitations = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SlambookPreferences", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_SlambookPreferences_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SlambookSendReceipts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SenderId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Key = table.Column<string>(type: "varchar(36)", unicode: false, maxLength: 36, nullable: false),
                    RequestHash = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    InvitationIdsJson = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SlambookSendReceipts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SlambookSendReceipts_AspNetUsers_SenderId",
                        column: x => x.SenderId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SlambookInvitations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BookId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SenderId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    RecipientId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Message = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    SnapshotTitle = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    QuestionCount = table.Column<int>(type: "int", nullable: false),
                    SnapshotDescription = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    QuestionVersion = table.Column<int>(type: "int", nullable: false),
                    QuestionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    AnswersJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    SentAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    DraftSavedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    SubmittedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SlambookInvitations", x => x.Id);
                    table.CheckConstraint("CK_SlambookInvitations_Answers", "[AnswersJson] IS NULL OR ISJSON([AnswersJson]) = 1");
                    table.CheckConstraint("CK_SlambookInvitations_Participants", "[SenderId] <> [RecipientId]");
                    table.CheckConstraint("CK_SlambookInvitations_Questions", "ISJSON([QuestionsJson]) = 1");
                    table.CheckConstraint("CK_SlambookInvitations_Status", "([Status] = 0 AND [SubmittedAt] IS NULL) OR ([Status] = 1 AND [SubmittedAt] IS NOT NULL AND [AnswersJson] IS NOT NULL AND [DraftSavedAt] IS NULL) OR ([Status] IN (2, 3) AND [SubmittedAt] IS NULL AND [AnswersJson] IS NULL AND [DraftSavedAt] IS NULL)");
                    table.ForeignKey(
                        name: "FK_SlambookInvitations_AspNetUsers_RecipientId",
                        column: x => x.RecipientId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_SlambookInvitations_SlambookBooks_BookId_SenderId",
                        columns: x => new { x.BookId, x.SenderId },
                        principalTable: "SlambookBooks",
                        principalColumns: new[] { "Id", "OwnerId" });
                });

            migrationBuilder.CreateIndex(
                name: "IX_SlambookBlocks_BlockedUserId",
                table: "SlambookBlocks",
                column: "BlockedUserId");

            migrationBuilder.CreateIndex(
                name: "IX_SlambookBooks_OwnerId_UpdatedAt_Id",
                table: "SlambookBooks",
                columns: new[] { "OwnerId", "UpdatedAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_SlambookInvitations_BookId_RecipientId",
                table: "SlambookInvitations",
                columns: new[] { "BookId", "RecipientId" },
                unique: true,
                filter: "[Status] IN (0, 1)");

            migrationBuilder.CreateIndex(
                name: "IX_SlambookInvitations_BookId_SenderId",
                table: "SlambookInvitations",
                columns: new[] { "BookId", "SenderId" });

            migrationBuilder.CreateIndex(
                name: "IX_SlambookInvitations_RecipientId_SentAt_Id",
                table: "SlambookInvitations",
                columns: new[] { "RecipientId", "SentAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_SlambookInvitations_SenderId_SentAt_Id",
                table: "SlambookInvitations",
                columns: new[] { "SenderId", "SentAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_SlambookSendReceipts_SenderId_Key",
                table: "SlambookSendReceipts",
                columns: new[] { "SenderId", "Key" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SlambookBlocks");

            migrationBuilder.DropTable(
                name: "SlambookInvitations");

            migrationBuilder.DropTable(
                name: "SlambookPreferences");

            migrationBuilder.DropTable(
                name: "SlambookSendReceipts");

            migrationBuilder.DropTable(
                name: "SlambookBooks");
        }
    }
}
````


### `MySocialMedia.Persistence/Migrations/20261128151442_AddSlambook.Designer.cs`

````csharp
// <auto-generated />
using System;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using PandeyFurniture.Persistence.Data;

#nullable disable

namespace MySocialMedia.Persistence.Migrations
{
    [DbContext(typeof(ApplicationDbContext))]
    [Migration("20261128151442_AddSlambook")]
    partial class AddSlambook
    {
        /// <inheritdoc />
        protected override void BuildTargetModel(ModelBuilder modelBuilder)
        {
#pragma warning disable 612, 618
            modelBuilder
                .HasAnnotation("ProductVersion", "10.0.15")
                .HasAnnotation("Relational:MaxIdentifierLength", 128);

            SqlServerModelBuilderExtensions.UseIdentityColumns(modelBuilder);

            modelBuilder.Entity("Domain.UserFollowing", b =>
                {
                    b.Property<string>("ObserverId")
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("TargetId")
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("ObserverId", "TargetId");

                    b.HasIndex("TargetId");

                    b.ToTable("UserFollowings");
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityRole", b =>
                {
                    b.Property<string>("Id")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("ConcurrencyStamp")
                        .IsConcurrencyToken()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Name")
                        .HasMaxLength(256)
                        .HasColumnType("nvarchar(256)");

                    b.Property<string>("NormalizedName")
                        .HasMaxLength(256)
                        .HasColumnType("nvarchar(256)");

                    b.HasKey("Id");

                    b.HasIndex("NormalizedName")
                        .IsUnique()
                        .HasDatabaseName("RoleNameIndex")
                        .HasFilter("[NormalizedName] IS NOT NULL");

                    b.ToTable("AspNetRoles", (string)null);
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityRoleClaim<string>", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    SqlServerPropertyBuilderExtensions.UseIdentityColumn(b.Property<int>("Id"));

                    b.Property<string>("ClaimType")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("ClaimValue")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("RoleId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("RoleId");

                    b.ToTable("AspNetRoleClaims", (string)null);
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserClaim<string>", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    SqlServerPropertyBuilderExtensions.UseIdentityColumn(b.Property<int>("Id"));

                    b.Property<string>("ClaimType")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("ClaimValue")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("UserId");

                    b.ToTable("AspNetUserClaims", (string)null);
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserLogin<string>", b =>
                {
                    b.Property<string>("LoginProvider")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("ProviderKey")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("ProviderDisplayName")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("LoginProvider", "ProviderKey");

                    b.HasIndex("UserId");

                    b.ToTable("AspNetUserLogins", (string)null);
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserRole<string>", b =>
                {
                    b.Property<string>("UserId")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("RoleId")
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("UserId", "RoleId");

                    b.HasIndex("RoleId");

                    b.ToTable("AspNetUserRoles", (string)null);
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserToken<string>", b =>
                {
                    b.Property<string>("UserId")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("LoginProvider")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("Name")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("Value")
                        .HasColumnType("nvarchar(max)");

                    b.HasKey("UserId", "LoginProvider", "Name");

                    b.ToTable("AspNetUserTokens", (string)null);
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.BlockedWord", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<bool>("IsActive")
                        .HasColumnType("bit");

                    b.Property<int>("Severity")
                        .HasColumnType("int");

                    b.Property<string>("Word")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.HasKey("Id");

                    b.ToTable("BlockedWords");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Comment", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("Content")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<int>("ModerationStatus")
                        .HasColumnType("int");

                    b.Property<Guid?>("ParentCommentId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<Guid>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("ParentCommentId");

                    b.HasIndex("UserId");

                    b.HasIndex("PostId", "CreatedAt", "Id");

                    b.ToTable("Comments");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.CommentLike", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<Guid>("CommentId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("UserId");

                    b.HasIndex("CommentId", "UserId")
                        .IsUnique();

                    b.ToTable("CommentLikes");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ContentReport", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<Guid?>("CommentId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("Description")
                        .HasColumnType("nvarchar(max)");

                    b.Property<Guid?>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<int>("Reason")
                        .HasColumnType("int");

                    b.Property<string>("ReporterUserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.Property<int>("Status")
                        .HasColumnType("int");

                    b.HasKey("Id");

                    b.HasIndex("CommentId");

                    b.HasIndex("PostId");

                    b.HasIndex("ReporterUserId");

                    b.ToTable("ContentReports");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Interest", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<bool>("IsActive")
                        .HasColumnType("bit");

                    b.Property<string>("Name")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<string>("Slug")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.HasKey("Id");

                    b.HasIndex("Slug")
                        .IsUnique();

                    b.ToTable("Interests");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Notification", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("ActorId")
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.Property<Guid?>("CommentId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<bool>("IsRead")
                        .HasColumnType("bit");

                    b.Property<Guid?>("PageId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<Guid?>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("RecipientId")
                        .IsRequired()
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.Property<int>("Type")
                        .HasColumnType("int");

                    b.HasKey("Id");

                    b.HasIndex("ActorId");

                    b.HasIndex("CommentId");

                    b.HasIndex("PageId");

                    b.HasIndex("PostId");

                    b.HasIndex("RecipientId", "CreatedAt");

                    b.HasIndex("RecipientId", "IsRead", "CreatedAt");

                    b.ToTable("Notifications");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Page", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("AboutPage")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Category")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("DisplayName")
                        .IsRequired()
                        .HasMaxLength(200)
                        .HasColumnType("nvarchar(200)");

                    b.Property<string>("Email")
                        .HasColumnType("nvarchar(max)");

                    b.Property<bool>("IsFeatured")
                        .HasColumnType("bit");

                    b.Property<string>("PageImageUrl")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("PageName")
                        .IsRequired()
                        .HasMaxLength(200)
                        .HasColumnType("nvarchar(200)");

                    b.Property<int>("PageType")
                        .HasColumnType("int");

                    b.Property<string>("PhoneNo")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Slug")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("Url")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("Slug")
                        .IsUnique();

                    b.HasIndex("UserId");

                    b.ToTable("Pages");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PageCategory", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<bool>("IsActive")
                        .HasColumnType("bit");

                    b.Property<string>("Name")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<string>("Slug")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.HasKey("Id");

                    b.HasIndex("Slug")
                        .IsUnique();

                    b.ToTable("PageCategories", (string)null);
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PageType", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    SqlServerPropertyBuilderExtensions.UseIdentityColumn(b.Property<int>("Id"));

                    b.Property<string>("Name")
                        .IsRequired()
                        .HasMaxLength(255)
                        .HasColumnType("nvarchar(255)");

                    b.Property<int>("TypeId")
                        .HasColumnType("int");

                    b.HasKey("Id");

                    b.ToTable("PageTypes");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PageTypeMapping", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<Guid>("PageId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<int>("Type")
                        .HasColumnType("int");

                    b.HasKey("Id");

                    b.HasIndex("PageId");

                    b.ToTable("PageTypeMappings");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Post", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("Content")
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<int>("ModerationStatus")
                        .HasColumnType("int");

                    b.Property<Guid?>("PageId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<int>("PostOwnerType")
                        .HasColumnType("int");

                    b.Property<int?>("PostType")
                        .HasColumnType("int");

                    b.Property<string>("Privacy")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("CreatedAt", "Id");

                    b.HasIndex("PageId", "CreatedAt", "Id");

                    b.HasIndex("UserId", "CreatedAt", "Id");

                    b.ToTable("Posts");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PostLike", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<Guid>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime?>("UnlikedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("UserId");

                    b.HasIndex("PostId", "UserId")
                        .IsUnique()
                        .HasFilter("[UnlikedAt] IS NULL");

                    b.ToTable("PostLikes");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PostMedia", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<TimeSpan?>("Duration")
                        .HasColumnType("time");

                    b.Property<long?>("FileSize")
                        .HasColumnType("bigint");

                    b.Property<int?>("Height")
                        .HasColumnType("int");

                    b.Property<Guid>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<int>("SortOrder")
                        .HasColumnType("int");

                    b.Property<string>("ThumbnailUrl")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Type")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Url")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<int?>("Width")
                        .HasColumnType("int");

                    b.HasKey("Id");

                    b.HasIndex("PostId", "SortOrder");

                    b.ToTable("PostMedia");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBlock", b =>
                {
                    b.Property<string>("UserId")
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("BlockedUserId")
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("UserId", "BlockedUserId");

                    SqlServerKeyBuilderExtensions.IsClustered(b.HasKey("UserId", "BlockedUserId"), false);

                    b.HasIndex("BlockedUserId");

                    b.ToTable("SlambookBlocks", null, t =>
                        {
                            t.HasCheckConstraint("CK_SlambookBlocks_Users", "[UserId] <> [BlockedUserId]");
                        });
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBook", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("Description")
                        .IsRequired()
                        .HasMaxLength(500)
                        .HasColumnType("nvarchar(500)");

                    b.Property<string>("OwnerId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.Property<int>("QuestionVersion")
                        .HasColumnType("int");

                    b.Property<string>("QuestionsJson")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<byte[]>("RowVersion")
                        .IsConcurrencyToken()
                        .IsRequired()
                        .ValueGeneratedOnAddOrUpdate()
                        .HasColumnType("rowversion");

                    b.Property<int>("Status")
                        .HasColumnType("int");

                    b.Property<string>("Title")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<DateTime>("UpdatedAt")
                        .HasColumnType("datetime2");

                    b.HasKey("Id");

                    b.HasIndex("OwnerId", "UpdatedAt", "Id");

                    b.ToTable("SlambookBooks", null, t =>
                        {
                            t.HasCheckConstraint("CK_SlambookBooks_Questions", "ISJSON([QuestionsJson]) = 1");

                            t.HasCheckConstraint("CK_SlambookBooks_Status", "[Status] IN (0, 1)");
                        });
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookInvitation", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("AnswersJson")
                        .HasColumnType("nvarchar(max)");

                    b.Property<Guid>("BookId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime?>("DraftSavedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("Message")
                        .IsRequired()
                        .HasMaxLength(500)
                        .HasColumnType("nvarchar(500)");

                    b.Property<int>("QuestionCount")
                        .HasColumnType("int");

                    b.Property<int>("QuestionVersion")
                        .HasColumnType("int");

                    b.Property<string>("QuestionsJson")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("RecipientId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.Property<byte[]>("RowVersion")
                        .IsConcurrencyToken()
                        .IsRequired()
                        .ValueGeneratedOnAddOrUpdate()
                        .HasColumnType("rowversion");

                    b.Property<string>("SenderId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.Property<DateTime>("SentAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("SnapshotDescription")
                        .IsRequired()
                        .HasMaxLength(500)
                        .HasColumnType("nvarchar(500)");

                    b.Property<string>("SnapshotTitle")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<int>("Status")
                        .HasColumnType("int");

                    b.Property<DateTime?>("SubmittedAt")
                        .HasColumnType("datetime2");

                    b.HasKey("Id");

                    b.HasIndex("BookId", "RecipientId")
                        .IsUnique()
                        .HasFilter("[Status] IN (0, 1)");

                    b.HasIndex("BookId", "SenderId");

                    b.HasIndex("RecipientId", "SentAt", "Id");

                    b.HasIndex("SenderId", "SentAt", "Id");

                    b.ToTable("SlambookInvitations", null, t =>
                        {
                            t.HasCheckConstraint("CK_SlambookInvitations_Answers", "[AnswersJson] IS NULL OR ISJSON([AnswersJson]) = 1");

                            t.HasCheckConstraint("CK_SlambookInvitations_Participants", "[SenderId] <> [RecipientId]");

                            t.HasCheckConstraint("CK_SlambookInvitations_Questions", "ISJSON([QuestionsJson]) = 1");

                            t.HasCheckConstraint("CK_SlambookInvitations_Status", "([Status] = 0 AND [SubmittedAt] IS NULL) OR ([Status] = 1 AND [SubmittedAt] IS NOT NULL AND [AnswersJson] IS NOT NULL AND [DraftSavedAt] IS NULL) OR ([Status] IN (2, 3) AND [SubmittedAt] IS NULL AND [AnswersJson] IS NULL AND [DraftSavedAt] IS NULL)");
                        });
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookPreference", b =>
                {
                    b.Property<string>("UserId")
                        .HasColumnType("nvarchar(450)");

                    b.Property<bool>("AcceptInvitations")
                        .HasColumnType("bit");

                    b.HasKey("UserId");

                    b.ToTable("SlambookPreferences", (string)null);
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookSendReceipt", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("InvitationIdsJson")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Key")
                        .IsRequired()
                        .HasMaxLength(36)
                        .IsUnicode(false)
                        .HasColumnType("varchar(36)");

                    b.Property<string>("RequestHash")
                        .IsRequired()
                        .HasMaxLength(64)
                        .IsUnicode(false)
                        .HasColumnType("varchar(64)");

                    b.Property<string>("SenderId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("SenderId", "Key")
                        .IsUnique();

                    b.ToTable("SlambookSendReceipts", (string)null);
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingNode", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("Content")
                        .IsRequired()
                        .HasMaxLength(5000)
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime>("CreatedAtUtc")
                        .HasColumnType("datetime2");

                    b.Property<string>("Kind")
                        .IsRequired()
                        .HasMaxLength(16)
                        .HasColumnType("nvarchar(16)");

                    b.Property<Guid?>("ParentId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<int?>("Score")
                        .HasColumnType("int");

                    b.Property<Guid>("SessionId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("Status")
                        .IsRequired()
                        .HasMaxLength(16)
                        .HasColumnType("nvarchar(16)");

                    b.Property<DateTime>("UpdatedAtUtc")
                        .HasColumnType("datetime2");

                    b.HasKey("Id");

                    b.HasIndex("SessionId", "ParentId");

                    b.HasIndex("SessionId", "UpdatedAtUtc");

                    b.ToTable("ThinkingNodes", null, t =>
                        {
                            t.HasCheckConstraint("CK_ThinkingNodes_Kind", "[Kind] IN ('Question', 'Answer')");

                            t.HasCheckConstraint("CK_ThinkingNodes_Score", "[Score] IS NULL OR ([Score] >= 0 AND [Score] <= 10)");

                            t.HasCheckConstraint("CK_ThinkingNodes_Status", "[Status] IN ('Open', 'Resolved')");
                        });
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingSession", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("CreatedAtUtc")
                        .HasColumnType("datetime2");

                    b.Property<string>("Title")
                        .IsRequired()
                        .HasMaxLength(120)
                        .HasColumnType("nvarchar(120)");

                    b.Property<DateTime>("UpdatedAtUtc")
                        .HasColumnType("datetime2");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("UserId", "Title");

                    b.HasIndex("UserId", "UpdatedAtUtc");

                    b.ToTable("ThinkingSessions", (string)null);
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserHiddenPost", b =>
                {
                    b.Property<string>("UserId")
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.Property<Guid>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("HiddenAt")
                        .HasColumnType("datetime2");

                    b.HasKey("UserId", "PostId");

                    b.HasIndex("PostId");

                    b.ToTable("UserHiddenPosts");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserInterest", b =>
                {
                    b.Property<string>("UserId")
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.Property<Guid>("InterestId")
                        .HasColumnType("uniqueidentifier");

                    b.HasKey("UserId", "InterestId");

                    b.HasIndex("InterestId");

                    b.ToTable("UserInterests");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserPageFollow", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("FollowedAt")
                        .HasColumnType("datetime2");

                    b.Property<Guid>("PageId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<int>("PageType")
                        .HasColumnType("int");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("PageId");

                    b.HasIndex("UserId", "PageId")
                        .IsUnique();

                    b.ToTable("UserPageFollows");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserPageFollowHistory", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("FollowedAt")
                        .HasColumnType("datetime2");

                    b.Property<Guid>("PageId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime?>("UnfollowedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("PageId", "FollowedAt");

                    b.HasIndex("UserId", "PageId")
                        .IsUnique()
                        .HasFilter("[UnfollowedAt] IS NULL");

                    b.ToTable("UserPageFollowHistories", (string)null);
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserSavedPost", b =>
                {
                    b.Property<string>("UserId")
                        .HasMaxLength(450)
                        .HasColumnType("nvarchar(450)");

                    b.Property<Guid>("PostId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("SavedAt")
                        .HasColumnType("datetime2");

                    b.HasKey("UserId", "PostId");

                    b.HasIndex("PostId");

                    b.ToTable("UserSavedPosts");
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.ApplicationUser", b =>
                {
                    b.Property<string>("Id")
                        .HasColumnType("nvarchar(450)");

                    b.Property<int>("AccessFailedCount")
                        .HasColumnType("int");

                    b.Property<string>("AdditionalName")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Bio")
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime?>("CommentRestrictedUntil")
                        .HasColumnType("datetime2");

                    b.Property<string>("ConcurrencyStamp")
                        .IsConcurrencyToken()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("CountryCode")
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime?>("DateOfBirth")
                        .HasColumnType("datetime2");

                    b.Property<string>("Email")
                        .HasMaxLength(256)
                        .HasColumnType("nvarchar(256)");

                    b.Property<bool>("EmailConfirmed")
                        .HasColumnType("bit");

                    b.Property<string>("FullName")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime?>("InterestsCompletedAtUtc")
                        .HasColumnType("datetime2");

                    b.Property<bool>("IsActive")
                        .HasColumnType("bit");

                    b.Property<bool>("LockoutEnabled")
                        .HasColumnType("bit");

                    b.Property<DateTimeOffset?>("LockoutEnd")
                        .HasColumnType("datetimeoffset");

                    b.Property<string>("NormalizedEmail")
                        .HasMaxLength(256)
                        .HasColumnType("nvarchar(256)");

                    b.Property<string>("NormalizedUserName")
                        .HasMaxLength(256)
                        .HasColumnType("nvarchar(256)");

                    b.Property<string>("PasswordHash")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("PhoneNumber")
                        .HasColumnType("nvarchar(max)");

                    b.Property<bool>("PhoneNumberConfirmed")
                        .HasColumnType("bit");

                    b.Property<DateTime?>("PostingRestrictedUntil")
                        .HasColumnType("datetime2");

                    b.Property<string>("ProfilePicture")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("SecurityStamp")
                        .HasColumnType("nvarchar(max)");

                    b.Property<int>("StrikeCount")
                        .HasColumnType("int");

                    b.Property<bool>("TwoFactorEnabled")
                        .HasColumnType("bit");

                    b.Property<string>("UserName")
                        .HasMaxLength(256)
                        .HasColumnType("nvarchar(256)");

                    b.Property<string>("UserNameSlug")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("NormalizedEmail")
                        .HasDatabaseName("EmailIndex");

                    b.HasIndex("NormalizedUserName")
                        .IsUnique()
                        .HasDatabaseName("UserNameIndex")
                        .HasFilter("[NormalizedUserName] IS NOT NULL");

                    b.HasIndex("UserNameSlug")
                        .IsUnique();

                    b.ToTable("AspNetUsers", (string)null);
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.OrderPayment", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    SqlServerPropertyBuilderExtensions.UseIdentityColumn(b.Property<int>("Id"));

                    b.Property<int>("Amount")
                        .HasColumnType("int");

                    b.Property<int>("OrderHeaderId")
                        .HasColumnType("int");

                    b.Property<DateTime>("PaidAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("RazorpayOrderId")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<string>("RazorpayPaymentId")
                        .IsRequired()
                        .HasMaxLength(100)
                        .HasColumnType("nvarchar(100)");

                    b.Property<string>("RazorpaySignature")
                        .IsRequired()
                        .HasMaxLength(200)
                        .HasColumnType("nvarchar(200)");

                    b.Property<byte[]>("RowVersion")
                        .IsRequired()
                        .HasColumnType("varbinary(max)");

                    b.Property<string>("Status")
                        .IsRequired()
                        .HasMaxLength(20)
                        .HasColumnType("nvarchar(20)");

                    b.HasKey("Id");

                    b.HasIndex("RazorpayPaymentId")
                        .IsUnique();

                    b.ToTable("OrderPayment");
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.RefreshToken", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("AbsoluteExpiry")
                        .HasColumnType("datetime2");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("CreatedByIp")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime>("ExpiresAt")
                        .HasColumnType("datetime2");

                    b.Property<bool>("IsRevoked")
                        .HasColumnType("bit");

                    b.Property<Guid?>("ReplacedByTokenId")
                        .HasColumnType("uniqueidentifier");

                    b.Property<string>("RevocationReason")
                        .HasColumnType("nvarchar(max)");

                    b.Property<DateTime?>("RevokedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("RevokedByIp")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("TokenHash")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserAgent")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.HasKey("Id");

                    b.HasIndex("ReplacedByTokenId");

                    b.ToTable("RefreshTokens");
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.SecurityEvent", b =>
                {
                    b.Property<Guid>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("uniqueidentifier");

                    b.Property<DateTime>("CreatedAt")
                        .HasColumnType("datetime2");

                    b.Property<string>("Details")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("EventType")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("IpAddress")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserAgent")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("UserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.HasKey("Id");

                    b.HasIndex("UserId", "CreatedAt");

                    b.ToTable("SecurityEvents");
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.UserAddress", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    SqlServerPropertyBuilderExtensions.UseIdentityColumn(b.Property<int>("Id"));

                    b.Property<string>("AddressLine1")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("ApplicationUserId")
                        .IsRequired()
                        .HasColumnType("nvarchar(450)");

                    b.Property<string>("City")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.Property<double?>("Latitude")
                        .HasColumnType("float");

                    b.Property<double?>("Longitude")
                        .HasColumnType("float");

                    b.Property<string>("PostalCode")
                        .HasColumnType("nvarchar(max)");

                    b.Property<string>("Street")
                        .IsRequired()
                        .HasColumnType("nvarchar(max)");

                    b.HasKey("Id");

                    b.HasIndex("ApplicationUserId");

                    b.ToTable("UserAddresses");
                });

            modelBuilder.Entity("Domain.UserFollowing", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "Observer")
                        .WithMany("Followings")
                        .HasForeignKey("ObserverId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "Target")
                        .WithMany("Followers")
                        .HasForeignKey("TargetId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("Observer");

                    b.Navigation("Target");
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityRoleClaim<string>", b =>
                {
                    b.HasOne("Microsoft.AspNetCore.Identity.IdentityRole", null)
                        .WithMany()
                        .HasForeignKey("RoleId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserClaim<string>", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserLogin<string>", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserRole<string>", b =>
                {
                    b.HasOne("Microsoft.AspNetCore.Identity.IdentityRole", null)
                        .WithMany()
                        .HasForeignKey("RoleId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("Microsoft.AspNetCore.Identity.IdentityUserToken<string>", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Comment", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Comment", "ParentComment")
                        .WithMany("Replies")
                        .HasForeignKey("ParentCommentId")
                        .OnDelete(DeleteBehavior.Restrict);

                    b.HasOne("MySocialMedia.Domain.Entities.Post", "Post")
                        .WithMany("Comments")
                        .HasForeignKey("PostId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "User")
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("ParentComment");

                    b.Navigation("Post");

                    b.Navigation("User");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.CommentLike", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Comment", "Comment")
                        .WithMany("CommentLikes")
                        .HasForeignKey("CommentId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "User")
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("Comment");

                    b.Navigation("User");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ContentReport", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Comment", "Comment")
                        .WithMany()
                        .HasForeignKey("CommentId");

                    b.HasOne("MySocialMedia.Domain.Entities.Post", "Post")
                        .WithMany()
                        .HasForeignKey("PostId");

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "ReporterUser")
                        .WithMany()
                        .HasForeignKey("ReporterUserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.Navigation("Comment");

                    b.Navigation("Post");

                    b.Navigation("ReporterUser");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Notification", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "Actor")
                        .WithMany()
                        .HasForeignKey("ActorId")
                        .OnDelete(DeleteBehavior.Restrict);

                    b.HasOne("MySocialMedia.Domain.Entities.Comment", "Comment")
                        .WithMany()
                        .HasForeignKey("CommentId")
                        .OnDelete(DeleteBehavior.SetNull);

                    b.HasOne("MySocialMedia.Domain.Entities.Page", "Page")
                        .WithMany()
                        .HasForeignKey("PageId")
                        .OnDelete(DeleteBehavior.SetNull);

                    b.HasOne("MySocialMedia.Domain.Entities.Post", "Post")
                        .WithMany()
                        .HasForeignKey("PostId")
                        .OnDelete(DeleteBehavior.SetNull);

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "Recipient")
                        .WithMany()
                        .HasForeignKey("RecipientId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("Actor");

                    b.Navigation("Comment");

                    b.Navigation("Page");

                    b.Navigation("Post");

                    b.Navigation("Recipient");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Page", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "User")
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("User");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PageTypeMapping", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Page", "Page")
                        .WithMany("Types")
                        .HasForeignKey("PageId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.Navigation("Page");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Post", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Page", "Page")
                        .WithMany("Posts")
                        .HasForeignKey("PageId")
                        .OnDelete(DeleteBehavior.Restrict);

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "User")
                        .WithMany("Posts")
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("Page");

                    b.Navigation("User");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PostLike", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Post", "Post")
                        .WithMany("Likes")
                        .HasForeignKey("PostId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "User")
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("Post");

                    b.Navigation("User");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.PostMedia", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Post", "Post")
                        .WithMany("Media")
                        .HasForeignKey("PostId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.Navigation("Post");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBlock", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("BlockedUserId")
                        .OnDelete(DeleteBehavior.NoAction)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.NoAction)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBook", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("OwnerId")
                        .OnDelete(DeleteBehavior.NoAction)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookInvitation", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("RecipientId")
                        .OnDelete(DeleteBehavior.NoAction)
                        .IsRequired();

                    b.HasOne("MySocialMedia.Domain.Entities.SlambookBook", null)
                        .WithMany()
                        .HasForeignKey("BookId", "SenderId")
                        .HasPrincipalKey("Id", "OwnerId")
                        .OnDelete(DeleteBehavior.NoAction)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookPreference", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookSendReceipt", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("SenderId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingNode", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.ThinkingSession", "Session")
                        .WithMany("Nodes")
                        .HasForeignKey("SessionId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.HasOne("MySocialMedia.Domain.Entities.ThinkingNode", null)
                        .WithMany()
                        .HasForeignKey("SessionId", "ParentId")
                        .HasPrincipalKey("SessionId", "Id")
                        .OnDelete(DeleteBehavior.Restrict);

                    b.Navigation("Session");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingSession", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserHiddenPost", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Post", null)
                        .WithMany()
                        .HasForeignKey("PostId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserInterest", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Interest", "Interest")
                        .WithMany()
                        .HasForeignKey("InterestId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.Navigation("Interest");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserPageFollow", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Page", "Page")
                        .WithMany("Followers")
                        .HasForeignKey("PageId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "User")
                        .WithMany("PageFollows")
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.Navigation("Page");

                    b.Navigation("User");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserPageFollowHistory", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Page", null)
                        .WithMany()
                        .HasForeignKey("PageId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.UserSavedPost", b =>
                {
                    b.HasOne("MySocialMedia.Domain.Entities.Post", null)
                        .WithMany()
                        .HasForeignKey("PostId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
                        .WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired();
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.RefreshToken", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.RefreshToken", "ReplacedByToken")
                        .WithMany()
                        .HasForeignKey("ReplacedByTokenId")
                        .OnDelete(DeleteBehavior.Restrict);

                    b.Navigation("ReplacedByToken");
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.UserAddress", b =>
                {
                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", "ApplicationUser")
                        .WithMany()
                        .HasForeignKey("ApplicationUserId")
                        .OnDelete(DeleteBehavior.Cascade)
                        .IsRequired();

                    b.Navigation("ApplicationUser");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Comment", b =>
                {
                    b.Navigation("CommentLikes");

                    b.Navigation("Replies");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Page", b =>
                {
                    b.Navigation("Followers");

                    b.Navigation("Posts");

                    b.Navigation("Types");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.Post", b =>
                {
                    b.Navigation("Comments");

                    b.Navigation("Likes");

                    b.Navigation("Media");
                });

            modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingSession", b =>
                {
                    b.Navigation("Nodes");
                });

            modelBuilder.Entity("PandeyFurniture.Domain.Entities.ApplicationUser", b =>
                {
                    b.Navigation("Followers");

                    b.Navigation("Followings");

                    b.Navigation("PageFollows");

                    b.Navigation("Posts");
                });
#pragma warning restore 612, 618
        }
    }
}
````


### `MySocialMedia.Tests/MySocialMedia.Tests.csproj`

````xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.14.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" PrivateAssets="all" />
    <ProjectReference Include="../MySocialMedia.Persistence/MySocialMedia.Persistence.csproj" />
  </ItemGroup>
</Project>
````


### `MySocialMedia.Tests/SlambookTests.cs`

````csharp
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using MySocialMedia.Application.Features.Slambook;
using MySocialMedia.Domain.Entities;
using PandeyFurniture.Persistence.Data;
using Xunit;

namespace MySocialMedia.Tests;

public sealed class SlambookTests
{
    private static readonly Guid QuestionId = Guid.NewGuid();

    [Fact]
    public void DraftCanBeEmptyButReadyBookNeedsQuestions()
    {
        var input = new BookInput("Memory book", null, "draft", [], null);
        Assert.Null(Rules.Book(input));
        Assert.NotNull(Rules.Book(input with { Status = "ready" }));
    }

    [Fact]
    public void RejectsDuplicateQuestionIdsAndNormalizedChoices()
    {
        var question = new Question(QuestionId, "Choose one", "single", true, ["Tea", "Coffee"]);
        var input = new BookInput("Memory book", null, "ready", [question], null);
        Assert.Null(Rules.Book(input));
        Assert.NotNull(Rules.Book(input with { Questions = [question, question] }));
        Assert.NotNull(Rules.Book(input with { Questions = [question with { Options = ["Tea", " tea "] }] }));
    }

    [Fact]
    public void RequiredAnswersCanBeOmittedFromDraftButNotSubmission()
    {
        Question[] questions = [new(QuestionId, "A favourite memory?", "long", true, [])];
        Assert.Null(Rules.Answers(questions, [], false));
        Assert.NotNull(Rules.Answers(questions, [], true));
        Assert.Null(Rules.Answers(questions, new() { [QuestionId] = JsonSerializer.SerializeToElement("A picnic") }, true));
    }

    [Fact]
    public void RejectsUnknownQuestionsAndInvalidChoiceAnswers()
    {
        Question[] questions = [new(QuestionId, "Pick places", "multiple", true, ["Park", "Museum"])];
        Assert.NotNull(Rules.Answers(questions, new()
        {
            [Guid.NewGuid()] = JsonSerializer.SerializeToElement(new[] { "Park" })
        }, true));
        Assert.NotNull(Rules.Answers(questions, new()
        {
            [QuestionId] = JsonSerializer.SerializeToElement(new[] { "Park", "Beach" })
        }, true));
        Assert.Null(Rules.Answers(questions, new()
        {
            [QuestionId] = JsonSerializer.SerializeToElement(new[] { "Park", "Museum" })
        }, true));
    }

    [Fact]
    public void ValidatesSendIdempotencyKeyAndBatchSize()
    {
        var input = new SendInput(Guid.NewGuid(), ["recipient"], "Hello");
        Assert.Null(Rules.Send(input, Guid.NewGuid().ToString("D")));
        Assert.NotNull(Rules.Send(input, ""));
        Assert.NotNull(Rules.Send(input with { RecipientIds = [] }, Guid.NewGuid().ToString("D")));
    }

    [Fact]
    public void SqlServerModelUsesVersionedRowsAndUniqueActiveInvitationIndex()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer("Server=localhost;Database=Unused;Integrated Security=True").Options;
        using var db = new ApplicationDbContext(options);
        var invitation = db.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(SlambookInvitation))!;
        Assert.True(invitation.FindProperty(nameof(SlambookInvitation.RowVersion))!.IsConcurrencyToken);
        var index = Assert.Single(invitation.GetIndexes().Where(candidate => candidate.IsUnique &&
            candidate.Properties.Select(property => property.Name).SequenceEqual(
                new[] { nameof(SlambookInvitation.BookId), nameof(SlambookInvitation.RecipientId) })));
        Assert.Equal("[Status] IN (0, 1)", index.GetFilter());
    }
}
````


## Changes to existing backend files

These patches show the integration edits against the API repository baseline.

### `MySocialMedia.Domain/Enums/NotificationType.cs`

````diff
diff --git a/MySocialMedia.Domain/Enums/NotificationType.cs b/MySocialMedia.Domain/Enums/NotificationType.cs
index 5531166..0b94765 100644
--- a/MySocialMedia.Domain/Enums/NotificationType.cs
+++ b/MySocialMedia.Domain/Enums/NotificationType.cs
@@ -1,4 +1,4 @@
-﻿using System;
+using System;
 using System.Collections.Generic;
 using System.Text;
 
@@ -12,6 +12,7 @@ namespace MySocialMedia.Domain.Enums
         PageFollowed,
         Mentioned,
         CommentLiked,
-        FriendRequest
+        FriendRequest,
+        SlambookInvitation
     }
 }
````


### `MySocialMedia.Persistence/Data/ApplicationDbContext.cs`

````diff
diff --git a/MySocialMedia.Persistence/Data/ApplicationDbContext.cs b/MySocialMedia.Persistence/Data/ApplicationDbContext.cs
index 64b3fea..528af9f 100644
--- a/MySocialMedia.Persistence/Data/ApplicationDbContext.cs
+++ b/MySocialMedia.Persistence/Data/ApplicationDbContext.cs
@@ -1,4 +1,4 @@
-﻿using Domain;
+using Domain;
 using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
 using Microsoft.EntityFrameworkCore;
 using MySocialMedia.Domain.Entities;
@@ -52,6 +52,7 @@ namespace PandeyFurniture.Persistence.Data
         protected override void OnModelCreating(ModelBuilder builder)
         {
             base.OnModelCreating(builder);
+            SlambookModel.Configure(builder);
 
 
             // =========================================================
````


### `MySocialMedia.Persistence/Migrations/ApplicationDbContextModelSnapshot.cs`

````diff
diff --git a/MySocialMedia.Persistence/Migrations/ApplicationDbContextModelSnapshot.cs b/MySocialMedia.Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
index 37284ea..c4cb529 100644
--- a/MySocialMedia.Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
+++ b/MySocialMedia.Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
@@ -620,6 +620,211 @@ namespace MySocialMedia.Persistence.Migrations
                     b.ToTable("PostMedia");
                 });
 
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBlock", b =>
+                {
+                    b.Property<string>("UserId")
+                        .HasColumnType("nvarchar(450)");
+
+                    b.Property<string>("BlockedUserId")
+                        .HasColumnType("nvarchar(450)");
+
+                    b.HasKey("UserId", "BlockedUserId");
+
+                    SqlServerKeyBuilderExtensions.IsClustered(b.HasKey("UserId", "BlockedUserId"), false);
+
+                    b.HasIndex("BlockedUserId");
+
+                    b.ToTable("SlambookBlocks", null, t =>
+                        {
+                            t.HasCheckConstraint("CK_SlambookBlocks_Users", "[UserId] <> [BlockedUserId]");
+                        });
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBook", b =>
+                {
+                    b.Property<Guid>("Id")
+                        .ValueGeneratedOnAdd()
+                        .HasColumnType("uniqueidentifier");
+
+                    b.Property<string>("Description")
+                        .IsRequired()
+                        .HasMaxLength(500)
+                        .HasColumnType("nvarchar(500)");
+
+                    b.Property<string>("OwnerId")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(450)");
+
+                    b.Property<int>("QuestionVersion")
+                        .HasColumnType("int");
+
+                    b.Property<string>("QuestionsJson")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(max)");
+
+                    b.Property<byte[]>("RowVersion")
+                        .IsConcurrencyToken()
+                        .IsRequired()
+                        .ValueGeneratedOnAddOrUpdate()
+                        .HasColumnType("rowversion");
+
+                    b.Property<int>("Status")
+                        .HasColumnType("int");
+
+                    b.Property<string>("Title")
+                        .IsRequired()
+                        .HasMaxLength(100)
+                        .HasColumnType("nvarchar(100)");
+
+                    b.Property<DateTime>("UpdatedAt")
+                        .HasColumnType("datetime2");
+
+                    b.HasKey("Id");
+
+                    b.HasIndex("OwnerId", "UpdatedAt", "Id");
+
+                    b.ToTable("SlambookBooks", null, t =>
+                        {
+                            t.HasCheckConstraint("CK_SlambookBooks_Questions", "ISJSON([QuestionsJson]) = 1");
+
+                            t.HasCheckConstraint("CK_SlambookBooks_Status", "[Status] IN (0, 1)");
+                        });
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookInvitation", b =>
+                {
+                    b.Property<Guid>("Id")
+                        .ValueGeneratedOnAdd()
+                        .HasColumnType("uniqueidentifier");
+
+                    b.Property<string>("AnswersJson")
+                        .HasColumnType("nvarchar(max)");
+
+                    b.Property<Guid>("BookId")
+                        .HasColumnType("uniqueidentifier");
+
+                    b.Property<DateTime?>("DraftSavedAt")
+                        .HasColumnType("datetime2");
+
+                    b.Property<string>("Message")
+                        .IsRequired()
+                        .HasMaxLength(500)
+                        .HasColumnType("nvarchar(500)");
+
+                    b.Property<int>("QuestionCount")
+                        .HasColumnType("int");
+
+                    b.Property<int>("QuestionVersion")
+                        .HasColumnType("int");
+
+                    b.Property<string>("QuestionsJson")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(max)");
+
+                    b.Property<string>("RecipientId")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(450)");
+
+                    b.Property<byte[]>("RowVersion")
+                        .IsConcurrencyToken()
+                        .IsRequired()
+                        .ValueGeneratedOnAddOrUpdate()
+                        .HasColumnType("rowversion");
+
+                    b.Property<string>("SenderId")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(450)");
+
+                    b.Property<DateTime>("SentAt")
+                        .HasColumnType("datetime2");
+
+                    b.Property<string>("SnapshotDescription")
+                        .IsRequired()
+                        .HasMaxLength(500)
+                        .HasColumnType("nvarchar(500)");
+
+                    b.Property<string>("SnapshotTitle")
+                        .IsRequired()
+                        .HasMaxLength(100)
+                        .HasColumnType("nvarchar(100)");
+
+                    b.Property<int>("Status")
+                        .HasColumnType("int");
+
+                    b.Property<DateTime?>("SubmittedAt")
+                        .HasColumnType("datetime2");
+
+                    b.HasKey("Id");
+
+                    b.HasIndex("BookId", "RecipientId")
+                        .IsUnique()
+                        .HasFilter("[Status] IN (0, 1)");
+
+                    b.HasIndex("BookId", "SenderId");
+
+                    b.HasIndex("RecipientId", "SentAt", "Id");
+
+                    b.HasIndex("SenderId", "SentAt", "Id");
+
+                    b.ToTable("SlambookInvitations", null, t =>
+                        {
+                            t.HasCheckConstraint("CK_SlambookInvitations_Answers", "[AnswersJson] IS NULL OR ISJSON([AnswersJson]) = 1");
+
+                            t.HasCheckConstraint("CK_SlambookInvitations_Participants", "[SenderId] <> [RecipientId]");
+
+                            t.HasCheckConstraint("CK_SlambookInvitations_Questions", "ISJSON([QuestionsJson]) = 1");
+
+                            t.HasCheckConstraint("CK_SlambookInvitations_Status", "([Status] = 0 AND [SubmittedAt] IS NULL) OR ([Status] = 1 AND [SubmittedAt] IS NOT NULL AND [AnswersJson] IS NOT NULL AND [DraftSavedAt] IS NULL) OR ([Status] IN (2, 3) AND [SubmittedAt] IS NULL AND [AnswersJson] IS NULL AND [DraftSavedAt] IS NULL)");
+                        });
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookPreference", b =>
+                {
+                    b.Property<string>("UserId")
+                        .HasColumnType("nvarchar(450)");
+
+                    b.Property<bool>("AcceptInvitations")
+                        .HasColumnType("bit");
+
+                    b.HasKey("UserId");
+
+                    b.ToTable("SlambookPreferences", (string)null);
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookSendReceipt", b =>
+                {
+                    b.Property<Guid>("Id")
+                        .ValueGeneratedOnAdd()
+                        .HasColumnType("uniqueidentifier");
+
+                    b.Property<string>("InvitationIdsJson")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(max)");
+
+                    b.Property<string>("Key")
+                        .IsRequired()
+                        .HasMaxLength(36)
+                        .IsUnicode(false)
+                        .HasColumnType("varchar(36)");
+
+                    b.Property<string>("RequestHash")
+                        .IsRequired()
+                        .HasMaxLength(64)
+                        .IsUnicode(false)
+                        .HasColumnType("varchar(64)");
+
+                    b.Property<string>("SenderId")
+                        .IsRequired()
+                        .HasColumnType("nvarchar(450)");
+
+                    b.HasKey("Id");
+
+                    b.HasIndex("SenderId", "Key")
+                        .IsUnique();
+
+                    b.ToTable("SlambookSendReceipts", (string)null);
+                });
+
             modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingNode", b =>
                 {
                     b.Property<Guid>("Id")
@@ -1346,6 +1551,64 @@ namespace MySocialMedia.Persistence.Migrations
                     b.Navigation("Post");
                 });
 
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBlock", b =>
+                {
+                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
+                        .WithMany()
+                        .HasForeignKey("BlockedUserId")
+                        .OnDelete(DeleteBehavior.NoAction)
+                        .IsRequired();
+
+                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
+                        .WithMany()
+                        .HasForeignKey("UserId")
+                        .OnDelete(DeleteBehavior.NoAction)
+                        .IsRequired();
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookBook", b =>
+                {
+                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
+                        .WithMany()
+                        .HasForeignKey("OwnerId")
+                        .OnDelete(DeleteBehavior.NoAction)
+                        .IsRequired();
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookInvitation", b =>
+                {
+                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
+                        .WithMany()
+                        .HasForeignKey("RecipientId")
+                        .OnDelete(DeleteBehavior.NoAction)
+                        .IsRequired();
+
+                    b.HasOne("MySocialMedia.Domain.Entities.SlambookBook", null)
+                        .WithMany()
+                        .HasForeignKey("BookId", "SenderId")
+                        .HasPrincipalKey("Id", "OwnerId")
+                        .OnDelete(DeleteBehavior.NoAction)
+                        .IsRequired();
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookPreference", b =>
+                {
+                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
+                        .WithMany()
+                        .HasForeignKey("UserId")
+                        .OnDelete(DeleteBehavior.Cascade)
+                        .IsRequired();
+                });
+
+            modelBuilder.Entity("MySocialMedia.Domain.Entities.SlambookSendReceipt", b =>
+                {
+                    b.HasOne("PandeyFurniture.Domain.Entities.ApplicationUser", null)
+                        .WithMany()
+                        .HasForeignKey("SenderId")
+                        .OnDelete(DeleteBehavior.Cascade)
+                        .IsRequired();
+                });
+
             modelBuilder.Entity("MySocialMedia.Domain.Entities.ThinkingNode", b =>
                 {
                     b.HasOne("MySocialMedia.Domain.Entities.ThinkingSession", "Session")
````


### `MySocialMedia.Api/Extensions/InfrastructureServiceCollectionExtensions.cs`

````diff
diff --git a/MySocialMedia.Api/Extensions/InfrastructureServiceCollectionExtensions.cs b/MySocialMedia.Api/Extensions/InfrastructureServiceCollectionExtensions.cs
index 3cbc4a1..7e28274 100644
--- a/MySocialMedia.Api/Extensions/InfrastructureServiceCollectionExtensions.cs
+++ b/MySocialMedia.Api/Extensions/InfrastructureServiceCollectionExtensions.cs
@@ -1,4 +1,4 @@
-﻿using Microsoft.AspNetCore.Identity;
+using Microsoft.AspNetCore.Identity;
 using Microsoft.EntityFrameworkCore;
 using Microsoft.Extensions.Diagnostics.HealthChecks;
 using MySocialMedia.Application.Interfaces.Repositories;
@@ -76,6 +76,7 @@ namespace PandeyFurniture.Api.Extensions
             services.AddScoped<IUserActivityRepository, UserActivityRepository>();
             services.AddScoped<IPostPreferenceRepository, PostPreferenceRepository>();
             services.AddScoped<IThinkingSessionRepository, ThinkingSessionRepository>();
+            services.AddScoped<MySocialMedia.Application.Features.Slambook.ISlambookRepository, SlambookRepository>();
             //services.AddScoped<IPaymentRepository, PaymentRepository>();
             //services.AddScoped<IUserProfileService, UserProfileService>();
             //services.AddScoped<IUserRepository, UserRepository>();
@@ -109,6 +110,16 @@ namespace PandeyFurniture.Api.Extensions
             services.AddHostedService<EmailBackgroundWorker>();
             services.AddRateLimiter(options =>
             {
+                options.AddPolicy("slambook-send", context =>
+                    RateLimitPartition.GetFixedWindowLimiter(
+                        context.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ??
+                        context.Connection.RemoteIpAddress?.ToString() ?? "anonymous",
+                        _ => new FixedWindowRateLimiterOptions
+                        {
+                            PermitLimit = 10,
+                            Window = TimeSpan.FromMinutes(1),
+                            QueueLimit = 0
+                        }));
                 // LOGIN POLICY
                 options.AddPolicy(RateLimitConstants.LoginPolicy, httpContext =>
                     RateLimitPartition.GetFixedWindowLimiter(
````


### `MySocialMedia.Api/Program.cs`

````diff
diff --git a/MySocialMedia.Api/Program.cs b/MySocialMedia.Api/Program.cs
index 70e3668..5403304 100644
--- a/MySocialMedia.Api/Program.cs
+++ b/MySocialMedia.Api/Program.cs
@@ -1,4 +1,4 @@
-﻿using Hangfire;
+using Hangfire;
 using Hangfire.Dashboard;
 using Hangfire.SqlServer;
 using HealthChecks.UI.Client;
@@ -141,9 +141,9 @@ app.UseCorsPolicy();
 
 app.UseMiddleware<GlobalExceptionMiddleware>();
 
-// 1. Rate Limiting should come BEFORE Authentication/Authorization
-app.UseRateLimiter();
+// Resolve the authenticated identity before applying user-partitioned rate limits.
 app.UseAuthentication();
+app.UseRateLimiter();
 app.UseAuthorization();
 
 // Send unauthenticated browsers to the login page instead of a blank 401
````


### `MySocialMedia.slnx`

````diff
diff --git a/MySocialMedia.slnx b/MySocialMedia.slnx
index cba3dcd..dc7000f 100644
--- a/MySocialMedia.slnx
+++ b/MySocialMedia.slnx
@@ -4,5 +4,6 @@
   <Project Path="MySocialMedia.Domain/MySocialMedia.Domain.csproj" />
   <Project Path="MySocialMedia.Infrastructure/MySocialMedia.Infrastructure.csproj" />
   <Project Path="MySocialMedia.Persistence/MySocialMedia.Persistence.csproj" />
+  <Project Path="MySocialMedia.Tests/MySocialMedia.Tests.csproj" />
   <Project Path="Shared/Shared.csproj" />
 </Solution>
````

