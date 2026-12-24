using Microsoft.EntityFrameworkCore;
using RestaurantBooking.Api.Contracts;
using RestaurantBooking.Api.Data;
using RestaurantBooking.Api.Infrastructure;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Endpoints;

public static class TableEndpoints
{
    public static void MapTableEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/tables").WithTags("Столики");

        group.MapGet("", async (AppDbContext db) =>
        {
            var tables = await db.Tables.AsNoTracking()
                .Include(t => t.Zone)
                .Where(t => t.IsActive)
                .OrderBy(t => t.ZoneId)
                .ThenBy(t => t.Number)
                .ToListAsync();
            return Results.Ok(tables.Select(t => t.ToDto()).ToList());
        })
        .WithName("GetTables")
        .WithSummary("Список активных столиков")
        .Produces<List<TableDto>>();

        group.MapGet("/available", GetAvailableTables)
            .WithName("GetAvailableTables")
            .WithSummary("Найти свободные столики")
            .WithDescription("Возвращает активные столики, подходящие по вместимости и зоне, на которых нет подтверждённой брони, пересекающейся с выбранным интервалом.")
            .Produces<List<TableDto>>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest);

        group.MapPost("", CreateTable)
            .RequireAuthorization("AdminOnly")
            .WithName("CreateTable")
            .WithSummary("Создать столик (администратор)")
            .Produces<TableDto>(StatusCodes.Status201Created)
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapPut("/{id:int}", UpdateTable)
            .RequireAuthorization("AdminOnly")
            .WithName("UpdateTable")
            .WithSummary("Изменить столик (администратор)")
            .Produces<TableDto>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapDelete("/{id:int}", ArchiveTable)
            .RequireAuthorization("AdminOnly")
            .WithName("ArchiveTable")
            .WithSummary("Убрать столик в архив (администратор)")
            .WithDescription("Столик нельзя убрать в архив, если на него есть активные брони. История броней сохраняется.")
            .Produces(StatusCodes.Status204NoContent)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapPost("/{id:int}/restore", RestoreTable)
            .RequireAuthorization("AdminOnly")
            .WithName("RestoreTable")
            .WithSummary("Восстановить столик из архива (администратор)")
            .Produces<TableDto>()
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        var adminGroup = app.MapGroup("/api/admin/tables")
            .WithTags("Столики (админ)")
            .RequireAuthorization("AdminOnly");

        adminGroup.MapGet("", async (AppDbContext db) =>
        {
            var tables = await db.Tables.AsNoTracking()
                .Include(t => t.Zone)
                .OrderBy(t => t.Number)
                .ToListAsync();
            return Results.Ok(tables.Select(t => t.ToDto()).ToList());
        })
        .WithName("GetAllTablesForAdmin")
        .WithSummary("Все столики, включая архивные (администратор)")
        .Produces<List<TableDto>>();
    }

    private static async Task<IResult> GetAvailableTables(
        string? date,
        string? startTime,
        int? durationMinutes,
        int? guests,
        int? zoneId,
        AppDbContext db)
    {
        if (!BookingRules.TryParseDate(date, out var parsedDate))
        {
            return Results.BadRequest(new ApiError("Некорректная дата. Используйте формат ГГГГ-ММ-ДД."));
        }

        if (!BookingRules.TryParseTime(startTime, out var parsedTime))
        {
            return Results.BadRequest(new ApiError("Некорректное время начала. Используйте формат ЧЧ:ММ."));
        }

        if (guests is null || guests < 1 || guests > BookingRules.MaxGuests)
        {
            return Results.BadRequest(new ApiError($"Количество гостей должно быть от 1 до {BookingRules.MaxGuests}."));
        }

        var duration = durationMinutes ?? BookingRules.DefaultDurationMinutes;
        var slotError = BookingRules.ValidateSlot(parsedDate, parsedTime, duration, out var startAt, out var endAt);
        if (slotError != null)
        {
            return Results.BadRequest(new ApiError(slotError));
        }

        var busyTableIds = await db.Bookings.AsNoTracking()
            .Where(b => b.Status == BookingStatus.Confirmed && b.StartAt < endAt && b.EndAt > startAt)
            .Select(b => b.TableId)
            .Distinct()
            .ToListAsync();

        var query = db.Tables.AsNoTracking()
            .Include(t => t.Zone)
            .Where(t => t.IsActive && t.Capacity >= guests.Value);

        if (zoneId.HasValue)
        {
            query = query.Where(t => t.ZoneId == zoneId.Value);
        }

        var tables = await query
            .OrderBy(t => t.ZoneId)
            .ThenBy(t => t.Number)
            .ToListAsync();

        var result = tables
            .Where(t => !busyTableIds.Contains(t.Id))
            .Select(t => t.ToDto())
            .ToList();

        return Results.Ok(result);
    }

    private static string? ValidateTable(TableRequest request, out string? description)
    {
        description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();

        if (request.Number < 1 || request.Number > BookingRules.MaxTableNumber)
        {
            return $"Номер столика должен быть от 1 до {BookingRules.MaxTableNumber}.";
        }

        if (request.Capacity < BookingRules.MinTableCapacity || request.Capacity > BookingRules.MaxTableCapacity)
        {
            return $"Вместимость столика должна быть от {BookingRules.MinTableCapacity} до {BookingRules.MaxTableCapacity} гостей.";
        }

        if (description is { Length: > 200 })
        {
            return "Описание столика не должно превышать 200 символов.";
        }

        if (request.ZoneId <= 0)
        {
            return "Выберите зону для столика.";
        }

        return null;
    }

    private static async Task<IResult> CreateTable(TableRequest request, AppDbContext db, BookingMutex mutex)
    {
        var error = ValidateTable(request, out var description);
        if (error != null)
        {
            return Results.BadRequest(new ApiError(error));
        }

        using var mutexScope = await mutex.AcquireAsync();

        var zone = await db.Zones.FirstOrDefaultAsync(z => z.Id == request.ZoneId);
        if (zone is null)
        {
            return Results.BadRequest(new ApiError("Выбранная зона не найдена."));
        }

        if (await db.Tables.AnyAsync(t => t.Number == request.Number))
        {
            return Results.Conflict(new ApiError(
                $"Столик с номером {request.Number} уже существует (возможно, он находится в архиве)."));
        }

        var table = new RestaurantTable
        {
            Number = request.Number,
            Capacity = request.Capacity,
            Description = description,
            ZoneId = zone.Id,
            Zone = zone,
            IsActive = true
        };

        db.Tables.Add(table);
        await db.SaveChangesAsync();

        return Results.Created($"/api/admin/tables/{table.Id}", table.ToDto());
    }

    private static async Task<IResult> UpdateTable(int id, TableRequest request, AppDbContext db, BookingMutex mutex)
    {
        var error = ValidateTable(request, out var description);
        if (error != null)
        {
            return Results.BadRequest(new ApiError(error));
        }

        using var mutexScope = await mutex.AcquireAsync();

        var table = await db.Tables.Include(t => t.Zone).FirstOrDefaultAsync(t => t.Id == id);
        if (table is null)
        {
            return Results.NotFound(new ApiError("Столик не найден."));
        }

        var zone = await db.Zones.FirstOrDefaultAsync(z => z.Id == request.ZoneId);
        if (zone is null)
        {
            return Results.BadRequest(new ApiError("Выбранная зона не найдена."));
        }

        if (await db.Tables.AnyAsync(t => t.Id != id && t.Number == request.Number))
        {
            return Results.Conflict(new ApiError($"Столик с номером {request.Number} уже существует."));
        }

        if (request.Capacity < table.Capacity)
        {
            var now = DateTime.Now;
            var hasActiveBookings = await db.Bookings.AnyAsync(b =>
                b.TableId == id && b.Status == BookingStatus.Confirmed && b.EndAt > now);
            if (hasActiveBookings)
            {
                return Results.Conflict(new ApiError(
                    "Нельзя уменьшить вместимость столика, пока на него есть активные брони: проверьте активные брони и количество гостей."));
            }
        }

        table.Number = request.Number;
        table.Capacity = request.Capacity;
        table.Description = description;
        table.ZoneId = zone.Id;
        table.Zone = zone;
        await db.SaveChangesAsync();

        return Results.Ok(table.ToDto());
    }

    private static async Task<IResult> ArchiveTable(int id, AppDbContext db, BookingMutex mutex)
    {
        using var mutexScope = await mutex.AcquireAsync();

        var table = await db.Tables.FirstOrDefaultAsync(t => t.Id == id);
        if (table is null)
        {
            return Results.NotFound(new ApiError("Столик не найден."));
        }

        if (!table.IsActive)
        {
            return Results.NoContent();
        }

        var now = DateTime.Now;
        var hasActiveBookings = await db.Bookings.AnyAsync(b =>
            b.TableId == id && b.Status == BookingStatus.Confirmed && b.EndAt > now);
        if (hasActiveBookings)
        {
            return Results.Conflict(new ApiError(
                $"Нельзя убрать столик №{table.Number} в архив: на него есть активные брони. Сначала завершите или отмените их."));
        }

        table.IsActive = false;
        await db.SaveChangesAsync();
        return Results.NoContent();
    }

    private static async Task<IResult> RestoreTable(int id, AppDbContext db, BookingMutex mutex)
    {
        using var mutexScope = await mutex.AcquireAsync();

        var table = await db.Tables.Include(t => t.Zone).FirstOrDefaultAsync(t => t.Id == id);
        if (table is null)
        {
            return Results.NotFound(new ApiError("Столик не найден."));
        }

        if (table.IsActive)
        {
            return Results.Ok(table.ToDto());
        }

        table.IsActive = true;
        await db.SaveChangesAsync();
        return Results.Ok(table.ToDto());
    }
}
