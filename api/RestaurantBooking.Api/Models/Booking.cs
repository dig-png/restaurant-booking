namespace RestaurantBooking.Api.Models;

public class Booking
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public int TableId { get; set; }
    public RestaurantTable? Table { get; set; }
    public string GuestName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Comment { get; set; }
    public int GuestsCount { get; set; }
    public DateTime StartAt { get; set; }
    public DateTime EndAt { get; set; }
    public BookingStatus Status { get; set; } = BookingStatus.Confirmed;
    public DateTime CreatedAt { get; set; }
}
