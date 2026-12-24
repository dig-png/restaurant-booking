using System.Net.Mail;
using Microsoft.EntityFrameworkCore;
using RestaurantBooking.Api.Contracts;
using RestaurantBooking.Api.Data;
using RestaurantBooking.Api.Infrastructure;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Endpoints;

public static class BookingEndpoints
{
    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int CodeLength = 6;

    public static void MapBookingEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/bookings").WithTags("Бронирования");

        group.MapPost("", CreateBooking)
            .WithName("CreateBooking")
            .WithSummary("Создать бронь столика")
            .WithDescription("Создаёт подтверждённую бронь и возвращает её вместе с уникальным кодом для управления бронью.")
            .Produces<BookingDto>(StatusCodes.Status201Created)
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapPost("/lookup", LookupBooking)
            .WithName("LookupBooking")
            .WithSummary("Найти бронь по коду и телефону")
            .Produces<BookingDto>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status404NotFound);

        group.MapPost("/{code}/cancel", CancelBooking)
            .WithName("CancelBooking")
            .WithSummary("Отменить бронь по коду и телефону")
            .WithDescription("Клиент может отменить подтверждённую бронь до времени её начала.")
            .Produces<BookingDto>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);
    }

    private static async Task<IResult> CreateBooking(CreateBookingRequest request, AppDbContext db, BookingMutex mutex)
    {
        if (request.TableId <= 0)
        {
            return Results.BadRequest(new ApiError("Выберите столик для бронирования."));
        }

        if (!BookingRules.TryParseDate(request.Date, out var date))
        {
            return Results.BadRequest(new ApiError("Некорректная дата. Используйте формат ГГГГ-ММ-ДД."));
        }

        if (!BookingRules.TryParseTime(request.StartTime, out var startTime))
        {
            return Results.BadRequest(new ApiError("Некорректное время начала. Используйте формат ЧЧ:ММ."));
        }

        if (request.GuestsCount < 1 || request.GuestsCount > BookingRules.MaxGuests)
        {
            return Results.BadRequest(new ApiError($"Количество гостей должно быть от 1 до {BookingRules.MaxGuests}."));
        }

        var guestName = (request.GuestName ?? string.Empty).Trim();
        if (guestName.Length < 2 || guestName.Length > 100)
        {
            return Results.BadRequest(new ApiError("Укажите имя гостя (от 2 до 100 символов)."));
        }

        var phone = (request.Phone ?? string.Empty).Trim();
        var phoneDigits = BookingRules.DigitsOnly(phone);
        if (phone.Length > 30 || phoneDigits.Length < 10 || phoneDigits.Length > 15)
        {
            return Results.BadRequest(new ApiError("Укажите корректный телефон (от 10 до 15 цифр)."));
        }

        var email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        if (email is not null)
        {
            if (email.Length > 120 || !MailAddress.TryCreate(email, out _))
            {
                return Results.BadRequest(new ApiError("Укажите корректный email или оставьте поле пустым."));
            }
        }

        var comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim();
        if (comment is { Length: > 500 })
        {
            return Results.BadRequest(new ApiError("Комментарий не должен превышать 500 символов."));
        }

        var slotError = BookingRules.ValidateSlot(date, startTime, request.DurationMinutes, out var startAt, out var endAt);
        if (slotError != null)
        {
            return Results.BadRequest(new ApiError(slotError));
        }

        using var mutexScope = await mutex.AcquireAsync();

        var table = await db.Tables.Include(t => t.Zone).FirstOrDefaultAsync(t => t.Id == request.TableId);
        if (table is null)
        {
            return Results.NotFound(new ApiError("Столик не найден."));
        }

        if (!table.IsActive)
        {
            return Results.Conflict(new ApiError($"Столик №{table.Number} сейчас недоступен для бронирования. Выберите другой столик."));
        }

        if (request.GuestsCount > table.Capacity)
        {
            return Results.BadRequest(new ApiError(
                $"Столик №{table.Number} вмещает не более {table.Capacity} гостей. Выберите другой столик или уменьшите количество гостей."));
        }

        var hasConflict = await db.Bookings.AnyAsync(b =>
            b.TableId == table.Id
            && b.Status == BookingStatus.Confirmed
            && b.StartAt < endAt
            && b.EndAt > startAt);

        if (hasConflict)
        {
            return Results.Conflict(new ApiError(
                $"Столик №{table.Number} уже забронирован на выбранное время. Выберите другое время или другой столик."));
        }

        var booking = new Booking
        {
            Code = await GenerateUniqueCodeAsync(db),
            TableId = table.Id,
            Table = table,
            GuestName = guestName,
            Phone = phone,
            Email = email,
            Comment = comment,
            GuestsCount = request.GuestsCount,
            StartAt = startAt,
            EndAt = endAt,
            Status = BookingStatus.Confirmed,
            CreatedAt = DateTime.Now
        };

        db.Bookings.Add(booking);
        await db.SaveChangesAsync();

        return Results.Created($"/api/bookings/{booking.Code}", booking.ToDto());
    }

    private static async Task<IResult> LookupBooking(LookupBookingRequest request, AppDbContext db)
    {
        var code = (request.Code ?? string.Empty).Trim().ToUpperInvariant();
        var phone = (request.Phone ?? string.Empty).Trim();
        if (code.Length == 0 || phone.Length == 0)
        {
            return Results.BadRequest(new ApiError("Укажите код брони и телефон."));
        }

        var booking = await db.Bookings.AsNoTracking()
            .Include(b => b.Table)
            .ThenInclude(t => t!.Zone)
            .FirstOrDefaultAsync(b => b.Code == code);

        if (booking is null || !BookingRules.PhoneMatches(booking.Phone, phone))
        {
            return Results.NotFound(new ApiError("Бронь с таким кодом и телефоном не найдена. Проверьте введённые данные."));
        }

        return Results.Ok(booking.ToDto());
    }

    private static async Task<IResult> CancelBooking(string code, CancelBookingRequest request, AppDbContext db, BookingMutex mutex)
    {
        var normalizedCode = code.Trim().ToUpperInvariant();
        var phone = (request.Phone ?? string.Empty).Trim();
        if (phone.Length == 0)
        {
            return Results.BadRequest(new ApiError("Укажите телефон, на который оформлена бронь."));
        }

        using var mutexScope = await mutex.AcquireAsync();

        var booking = await db.Bookings
            .Include(b => b.Table)
            .ThenInclude(t => t!.Zone)
            .FirstOrDefaultAsync(b => b.Code == normalizedCode);

        if (booking is null || !BookingRules.PhoneMatches(booking.Phone, phone))
        {
            return Results.NotFound(new ApiError("Бронь не найдена. Проверьте код и телефон."));
        }

        if (booking.Status == BookingStatus.Cancelled)
        {
            return Results.Conflict(new ApiError("Эта бронь уже отменена."));
        }

        if (booking.Status == BookingStatus.Completed)
        {
            return Results.Conflict(new ApiError("Завершённую бронь нельзя отменить."));
        }

        if (booking.StartAt <= DateTime.Now)
        {
            return Results.Conflict(new ApiError(
                "Бронь уже началась — отменить её самостоятельно нельзя. Обратитесь к администратору ресторана."));
        }

        booking.Status = BookingStatus.Cancelled;
        await db.SaveChangesAsync();
        return Results.Ok(booking.ToDto());
    }

    private static async Task<string> GenerateUniqueCodeAsync(AppDbContext db)
    {
        for (var attempt = 0; attempt < 30; attempt++)
        {
            var code = new string(Enumerable.Range(0, CodeLength)
                .Select(_ => CodeAlphabet[Random.Shared.Next(CodeAlphabet.Length)])
                .ToArray());

            if (!await db.Bookings.AnyAsync(b => b.Code == code))
            {
                return code;
            }
        }

        throw new InvalidOperationException("Не удалось сгенерировать уникальный код брони.");
    }
}
