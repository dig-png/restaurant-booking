using System.Globalization;
using RestaurantBooking.Api.Contracts;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Infrastructure;

public static class Mapping
{
    public static BookingDto ToDto(this Booking booking)
    {
        var table = booking.Table;
        return new BookingDto(
            booking.Id,
            booking.Code,
            booking.TableId,
            table?.Number ?? 0,
            table?.Zone?.Name ?? string.Empty,
            table?.Capacity ?? 0,
            booking.GuestName,
            booking.Phone,
            booking.Email,
            booking.Comment,
            booking.GuestsCount,
            booking.StartAt.ToString(BookingRules.DateFormat, CultureInfo.InvariantCulture),
            booking.StartAt.ToString(BookingRules.TimeFormat, CultureInfo.InvariantCulture),
            booking.EndAt.ToString(BookingRules.TimeFormat, CultureInfo.InvariantCulture),
            (int)(booking.EndAt - booking.StartAt).TotalMinutes,
            booking.Status,
            booking.CreatedAt);
    }

    public static TableDto ToDto(this RestaurantTable table) => new(
        table.Id,
        table.Number,
        table.Capacity,
        table.Description,
        table.ZoneId,
        table.Zone?.Name ?? string.Empty,
        table.IsActive);

    public static ZoneDto ToDto(this Zone zone, int tablesCount) => new(
        zone.Id,
        zone.Name,
        zone.Description,
        tablesCount);
}
