using System.Globalization;
using Microsoft.EntityFrameworkCore;
using RestaurantBooking.Api.Contracts;
using RestaurantBooking.Api.Data;
using RestaurantBooking.Api.Infrastructure;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Endpoints;

public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/admin")
            .WithTags("Админ: брони и статистика")
            .RequireAuthorization("AdminOnly");

        group.MapGet("/bookings", GetBookings)
            .WithName("AdminGetBookings")
            .WithSummary("Список броней с фильтрами (администратор)")
            .WithDescription("Фильтры: from, to (даты в формате ГГГГ-ММ-ДД), status (Confirmed, Completed, Cancelled), zoneId, tableId, search (имя, телефон или код).")
            .Produces<List<BookingDto>>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest);

        group.MapPatch("/bookings/{id:int}/status", UpdateBookingStatus)
            .WithName("AdminUpdateBookingStatus")
            .WithSummary("Изменить статус брони (администратор)")
            .WithDescription("Подтверждённую бронь можно перевести в Completed или Cancelled. Отменённую и завершённую бронь изменить нельзя.")
            .Produces<BookingDto>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapGet("/stats", GetStats)
            .WithName("AdminGetStats")
            .WithSummary("Статистика броней за период (администратор)")
            .WithDescription("Если период не указан, возвращается статистика за последние 30 дней (включая сегодняшний).")
            .Produces<StatsDto>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest);
    }

    private static async Task<IResult> GetBookings(
        string? from,
        string? to,
        string? status,
        int? zoneId,
        int? tableId,
        string? search,
        AppDbContext db)
    {
        DateOnly? fromDate = null;
        DateOnly? toDate = null;

        if (!string.IsNullOrWhiteSpace(from))
        {
            if (!BookingRules.TryParseDate(from, out var parsedFrom))
            {
                return Results.BadRequest(new ApiError("Некорректная дата начала периода. Используйте формат ГГГГ-ММ-ДД."));
            }

            fromDate = parsedFrom;
        }

        if (!string.IsNullOrWhiteSpace(to))
        {
            if (!BookingRules.TryParseDate(to, out var parsedTo))
            {
                return Results.BadRequest(new ApiError("Некорректная дата окончания периода. Используйте формат ГГГГ-ММ-ДД."));
            }

            toDate = parsedTo;
        }

        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
        {
            return Results.BadRequest(new ApiError("Дата начала периода не может быть позже даты окончания."));
        }

        BookingStatus? statusFilter = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!Enum.TryParse<BookingStatus>(status.Trim(), ignoreCase: true, out var parsedStatus)
                || !Enum.IsDefined(parsedStatus))
            {
                return Results.BadRequest(new ApiError(
                    "Некорректный статус. Допустимые значения: Confirmed, Completed, Cancelled."));
            }

            statusFilter = parsedStatus;
        }

        var query = db.Bookings.AsNoTracking()
            .Include(b => b.Table)
            .ThenInclude(t => t!.Zone)
            .AsQueryable();

        if (fromDate.HasValue)
        {
            var fromDt = fromDate.Value.ToDateTime(TimeOnly.MinValue);
            query = query.Where(b => b.StartAt >= fromDt);
        }

        if (toDate.HasValue)
        {
            var toExclusive = toDate.Value.AddDays(1).ToDateTime(TimeOnly.MinValue);
            query = query.Where(b => b.StartAt < toExclusive);
        }

        if (statusFilter.HasValue)
        {
            query = query.Where(b => b.Status == statusFilter.Value);
        }

        if (zoneId.HasValue)
        {
            query = query.Where(b => b.Table!.ZoneId == zoneId.Value);
        }

        if (tableId.HasValue)
        {
            query = query.Where(b => b.TableId == tableId.Value);
        }

        var bookings = await query
            .OrderByDescending(b => b.StartAt)
            .ThenByDescending(b => b.Id)
            .ToListAsync();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            var digits = BookingRules.DigitsOnly(term);
            bookings = bookings
                .Where(b =>
                    b.GuestName.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || b.Code.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || b.Phone.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || (digits.Length > 0 && BookingRules.DigitsOnly(b.Phone).Contains(digits, StringComparison.Ordinal)))
                .ToList();
        }

        return Results.Ok(bookings.Select(b => b.ToDto()).ToList());
    }

    private static async Task<IResult> UpdateBookingStatus(
        int id,
        UpdateBookingStatusRequest request,
        AppDbContext db,
        BookingMutex mutex)
    {
        if (string.IsNullOrWhiteSpace(request.Status)
            || !Enum.TryParse<BookingStatus>(request.Status.Trim(), ignoreCase: true, out var newStatus)
            || !Enum.IsDefined(newStatus))
        {
            return Results.BadRequest(new ApiError(
                "Некорректный статус. Допустимые значения: Confirmed, Completed, Cancelled."));
        }

        using var mutexScope = await mutex.AcquireAsync();

        var booking = await db.Bookings
            .Include(b => b.Table)
            .ThenInclude(t => t!.Zone)
            .FirstOrDefaultAsync(b => b.Id == id);

        if (booking is null)
        {
            return Results.NotFound(new ApiError("Бронь не найдена."));
        }

        if (booking.Status == newStatus)
        {
            return Results.Ok(booking.ToDto());
        }

        if (booking.Status == BookingStatus.Cancelled)
        {
            return Results.Conflict(new ApiError("Отменённую бронь нельзя изменить."));
        }

        if (booking.Status == BookingStatus.Completed)
        {
            return Results.Conflict(new ApiError("Завершённую бронь нельзя изменить."));
        }

        if (newStatus == BookingStatus.Confirmed)
        {
            return Results.Conflict(new ApiError(
                "Подтверждённую бронь можно перевести только в Completed или Cancelled."));
        }

        booking.Status = newStatus;
        await db.SaveChangesAsync();
        return Results.Ok(booking.ToDto());
    }

    private static async Task<IResult> GetStats(string? from, string? to, AppDbContext db)
    {
        var today = DateOnly.FromDateTime(DateTime.Now);
        var toDate = today;
        var fromDate = today.AddDays(-29);

        if (!string.IsNullOrWhiteSpace(from) && !BookingRules.TryParseDate(from, out fromDate))
        {
            return Results.BadRequest(new ApiError("Некорректная дата начала периода. Используйте формат ГГГГ-ММ-ДД."));
        }

        if (!string.IsNullOrWhiteSpace(to) && !BookingRules.TryParseDate(to, out toDate))
        {
            return Results.BadRequest(new ApiError("Некорректная дата окончания периода. Используйте формат ГГГГ-ММ-ДД."));
        }

        if (fromDate > toDate)
        {
            return Results.BadRequest(new ApiError("Дата начала периода не может быть позже даты окончания."));
        }

        var start = fromDate.ToDateTime(TimeOnly.MinValue);
        var endExclusive = toDate.AddDays(1).ToDateTime(TimeOnly.MinValue);

        var bookings = await db.Bookings.AsNoTracking()
            .Include(b => b.Table)
            .ThenInclude(t => t!.Zone)
            .Where(b => b.StartAt >= start && b.StartAt < endExclusive)
            .ToListAsync();

        var confirmed = bookings.Count(b => b.Status == BookingStatus.Confirmed);
        var completed = bookings.Count(b => b.Status == BookingStatus.Completed);
        var cancelled = bookings.Count(b => b.Status == BookingStatus.Cancelled);

        var activeBookings = bookings.Where(b => b.Status != BookingStatus.Cancelled).ToList();
        var totalGuests = activeBookings.Sum(b => b.GuestsCount);

        var byDay = bookings.Count == 0
            ? new List<DayStatsDto>()
            : bookings
                .GroupBy(b => DateOnly.FromDateTime(b.StartAt))
                .OrderBy(g => g.Key)
                .Select(g =>
                {
                    var dayConfirmed = g.Count(b => b.Status == BookingStatus.Confirmed);
                    var dayCompleted = g.Count(b => b.Status == BookingStatus.Completed);
                    var dayCancelled = g.Count(b => b.Status == BookingStatus.Cancelled);
                    return new DayStatsDto(
                        g.Key.ToString(BookingRules.DateFormat, CultureInfo.InvariantCulture),
                        dayConfirmed,
                        dayCompleted,
                        dayCancelled,
                        dayConfirmed + dayCompleted + dayCancelled);
                })
                .ToList();

        var topTables = activeBookings
            .GroupBy(b => b.TableId)
            .Select(g =>
            {
                var first = g.First();
                return new TopTableDto(
                    g.Key,
                    first.Table?.Number ?? 0,
                    first.Table?.Zone?.Name ?? string.Empty,
                    g.Count(),
                    g.Sum(b => b.GuestsCount));
            })
            .OrderByDescending(x => x.BookingsCount)
            .ThenByDescending(x => x.Guests)
            .ThenBy(x => x.Number)
            .Take(5)
            .ToList();

        var byZone = activeBookings
            .GroupBy(b => b.Table?.ZoneId ?? 0)
            .Select(g =>
            {
                var first = g.First();
                return new ZoneStatsDto(
                    g.Key,
                    first.Table?.Zone?.Name ?? string.Empty,
                    g.Count(),
                    g.Sum(b => b.GuestsCount));
            })
            .OrderByDescending(x => x.BookingsCount)
            .ThenBy(x => x.ZoneName)
            .ToList();

        var stats = new StatsDto(
            fromDate.ToString(BookingRules.DateFormat, CultureInfo.InvariantCulture),
            toDate.ToString(BookingRules.DateFormat, CultureInfo.InvariantCulture),
            bookings.Count,
            confirmed,
            completed,
            cancelled,
            totalGuests,
            byDay,
            topTables,
            byZone);

        return Results.Ok(stats);
    }
}
