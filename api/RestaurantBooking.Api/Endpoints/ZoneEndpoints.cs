using Microsoft.EntityFrameworkCore;
using RestaurantBooking.Api.Contracts;
using RestaurantBooking.Api.Data;
using RestaurantBooking.Api.Infrastructure;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Endpoints;

public static class ZoneEndpoints
{
    public static void MapZoneEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/zones").WithTags("Зоны");

        group.MapGet("", async (AppDbContext db) =>
        {
            var zones = await db.Zones.AsNoTracking()
                .OrderBy(z => z.Id)
                .Select(z => new ZoneDto(z.Id, z.Name, z.Description, z.Tables.Count(t => t.IsActive)))
                .ToListAsync();
            return Results.Ok(zones);
        })
        .WithName("GetZones")
        .WithSummary("Список зон ресторана")
        .Produces<List<ZoneDto>>();

        group.MapPost("", CreateZone)
            .RequireAuthorization("AdminOnly")
            .WithName("CreateZone")
            .WithSummary("Создать зону (администратор)")
            .Produces<ZoneDto>(StatusCodes.Status201Created)
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapPut("/{id:int}", UpdateZone)
            .RequireAuthorization("AdminOnly")
            .WithName("UpdateZone")
            .WithSummary("Изменить зону (администратор)")
            .Produces<ZoneDto>()
            .Produces<ApiError>(StatusCodes.Status400BadRequest)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);

        group.MapDelete("/{id:int}", DeleteZone)
            .RequireAuthorization("AdminOnly")
            .WithName("DeleteZone")
            .WithSummary("Удалить зону (администратор)")
            .Produces(StatusCodes.Status204NoContent)
            .Produces<ApiError>(StatusCodes.Status404NotFound)
            .Produces<ApiError>(StatusCodes.Status409Conflict);
    }

    private static string? ValidateZone(ZoneRequest request, out string name, out string? description)
    {
        name = (request.Name ?? string.Empty).Trim();
        description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();

        if (name.Length < 2 || name.Length > 60)
        {
            return "Название зоны должно содержать от 2 до 60 символов.";
        }

        if (description is { Length: > 200 })
        {
            return "Описание зоны не должно превышать 200 символов.";
        }

        return null;
    }

    private static async Task<IResult> CreateZone(ZoneRequest request, AppDbContext db, BookingMutex mutex)
    {
        var error = ValidateZone(request, out var name, out var description);
        if (error != null)
        {
            return Results.BadRequest(new ApiError(error));
        }

        using var mutexScope = await mutex.AcquireAsync();

        // Сравниваем названия в памяти: SQLite-функция lower() не работает с кириллицей.
        var existingNames = await db.Zones.AsNoTracking().Select(z => z.Name).ToListAsync();
        if (existingNames.Any(existing => string.Equals(existing, name, StringComparison.OrdinalIgnoreCase)))
        {
            return Results.Conflict(new ApiError($"Зона «{name}» уже существует."));
        }

        var zone = new Zone { Name = name, Description = description };
        db.Zones.Add(zone);
        await db.SaveChangesAsync();

        return Results.Created($"/api/zones/{zone.Id}", zone.ToDto(0));
    }

    private static async Task<IResult> UpdateZone(int id, ZoneRequest request, AppDbContext db, BookingMutex mutex)
    {
        var error = ValidateZone(request, out var name, out var description);
        if (error != null)
        {
            return Results.BadRequest(new ApiError(error));
        }

        using var mutexScope = await mutex.AcquireAsync();

        var zone = await db.Zones.Include(z => z.Tables).FirstOrDefaultAsync(z => z.Id == id);
        if (zone is null)
        {
            return Results.NotFound(new ApiError("Зона не найдена."));
        }

        var existingNames = await db.Zones.AsNoTracking()
            .Where(z => z.Id != id)
            .Select(z => z.Name)
            .ToListAsync();
        if (existingNames.Any(existing => string.Equals(existing, name, StringComparison.OrdinalIgnoreCase)))
        {
            return Results.Conflict(new ApiError($"Зона «{name}» уже существует."));
        }

        zone.Name = name;
        zone.Description = description;
        await db.SaveChangesAsync();

        return Results.Ok(zone.ToDto(zone.Tables.Count(t => t.IsActive)));
    }

    private static async Task<IResult> DeleteZone(int id, AppDbContext db, BookingMutex mutex)
    {
        using var mutexScope = await mutex.AcquireAsync();

        var zone = await db.Zones.FirstOrDefaultAsync(z => z.Id == id);
        if (zone is null)
        {
            return Results.NotFound(new ApiError("Зона не найдена."));
        }

        if (await db.Tables.AnyAsync(t => t.ZoneId == id))
        {
            return Results.Conflict(new ApiError(
                $"Нельзя удалить зону «{zone.Name}», пока в ней есть столики (включая архивные). Сначала перенесите или удалите столики."));
        }

        db.Zones.Remove(zone);
        await db.SaveChangesAsync();
        return Results.NoContent();
    }
}
