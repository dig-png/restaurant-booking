namespace RestaurantBooking.Api.Models;

public class RestaurantTable
{
    public int Id { get; set; }
    public int Number { get; set; }
    public int Capacity { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public int ZoneId { get; set; }
    public Zone? Zone { get; set; }
    public List<Booking> Bookings { get; set; } = new();
}
