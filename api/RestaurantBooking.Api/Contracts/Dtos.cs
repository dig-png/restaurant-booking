using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Contracts;

public record ApiError(string Message);

// Авторизация администратора
public record LoginRequest(string Username, string Password);
public record LoginResponse(string Token, string Username, DateTime ExpiresAt);
public record AdminInfoResponse(string Username);

// Зоны
public record ZoneDto(int Id, string Name, string? Description, int TablesCount);
public record ZoneRequest(string? Name, string? Description);

// Столики
public record TableDto(int Id, int Number, int Capacity, string? Description, int ZoneId, string ZoneName, bool IsActive);
public record TableRequest(int Number, int Capacity, int ZoneId, string? Description);

// Бронирования
public record BookingDto(
    int Id,
    string Code,
    int TableId,
    int TableNumber,
    string ZoneName,
    int TableCapacity,
    string GuestName,
    string Phone,
    string? Email,
    string? Comment,
    int GuestsCount,
    string Date,
    string StartTime,
    string EndTime,
    int DurationMinutes,
    BookingStatus Status,
    DateTime CreatedAt);

public record CreateBookingRequest(
    int TableId,
    string? Date,
    string? StartTime,
    int DurationMinutes,
    int GuestsCount,
    string? GuestName,
    string? Phone,
    string? Email,
    string? Comment);

public record LookupBookingRequest(string? Code, string? Phone);
public record CancelBookingRequest(string? Phone);
public record UpdateBookingStatusRequest(string? Status);

// Статистика
public record DayStatsDto(string Date, int Confirmed, int Completed, int Cancelled, int Total);
public record TopTableDto(int TableId, int Number, string ZoneName, int BookingsCount, int Guests);
public record ZoneStatsDto(int ZoneId, string ZoneName, int BookingsCount, int Guests);
public record StatsDto(
    string From,
    string To,
    int TotalBookings,
    int Confirmed,
    int Completed,
    int Cancelled,
    int TotalGuests,
    List<DayStatsDto> ByDay,
    List<TopTableDto> TopTables,
    List<ZoneStatsDto> ByZone);
