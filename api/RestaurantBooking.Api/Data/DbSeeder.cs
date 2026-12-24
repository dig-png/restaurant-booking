using System.Globalization;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Data;

public static class DbSeeder
{
    public static void Seed(AppDbContext db)
    {
        if (db.Zones.Any())
        {
            return;
        }

        var zones = new List<Zone>
        {
            new()
            {
                Name = "Зал",
                Description = "Основной зал ресторана с камином",
                Tables = new List<RestaurantTable>
                {
                    new() { Number = 1, Capacity = 2, Description = "У окна" },
                    new() { Number = 2, Capacity = 2, Description = "У окна" },
                    new() { Number = 3, Capacity = 4, Description = "В центре зала" },
                    new() { Number = 4, Capacity = 4, Description = "У стены" },
                    new() { Number = 5, Capacity = 6, Description = "У камина" },
                    new() { Number = 6, Capacity = 6, Description = "Большой стол в центре зала" }
                }
            },
            new()
            {
                Name = "Веранда",
                Description = "Открытая веранда с видом на сад",
                Tables = new List<RestaurantTable>
                {
                    new() { Number = 7, Capacity = 2, Description = "У перил" },
                    new() { Number = 8, Capacity = 2, Description = "В тени" },
                    new() { Number = 9, Capacity = 4, Description = "С видом на сад" },
                    new() { Number = 10, Capacity = 6, Description = "Семейный стол" }
                }
            },
            new()
            {
                Name = "VIP",
                Description = "Приватные комнаты для компаний",
                Tables = new List<RestaurantTable>
                {
                    new() { Number = 11, Capacity = 6, Description = "Закрытая комната" },
                    new() { Number = 12, Capacity = 8, Description = "Банкетный зал" }
                }
            }
        };

        db.Zones.AddRange(zones);
        db.SaveChanges();

        if (db.Bookings.Any())
        {
            return;
        }

        var tables = db.Tables.ToDictionary(t => t.Number);
        var today = DateOnly.FromDateTime(DateTime.Now);

        var demoBookings = new List<Booking>
        {
            Demo("DEMO01", tables[1], today.AddDays(-1), "18:00", 120, 2, "Анна Смирнова", "+7 (900) 123-45-01", BookingStatus.Completed),
            Demo("DEMO02", tables[5], today.AddDays(-1), "19:00", 120, 6, "Павел Орлов", "+7 (900) 123-45-02", BookingStatus.Completed),
            Demo("DEMO03", tables[3], today.AddDays(-2), "13:00", 120, 4, "Мария Волкова", "+7 (900) 123-45-03", BookingStatus.Completed, comment: "Детский стул"),
            Demo("DEMO04", tables[11], today.AddDays(-2), "19:30", 150, 6, "Игорь Лебедев", "+7 (900) 123-45-04", BookingStatus.Cancelled, comment: "Гости перенесли встречу"),
            Demo("DEMO05", tables[9], today.AddDays(-2), "12:00", 90, 4, "Ольга Козлова", "+7 (900) 123-45-05", BookingStatus.Completed),
            Demo("DEMO06", tables[12], today.AddDays(-4), "17:00", 240, 8, "Сергей Новиков", "+7 (900) 123-45-06", BookingStatus.Completed, comment: "День рождения"),
            Demo("DEMO07", tables[2], today.AddDays(-4), "20:00", 120, 2, "Елена Морозова", "+7 (900) 123-45-07", BookingStatus.Cancelled),
            Demo("DEMO08", tables[4], today.AddDays(-6), "18:30", 120, 4, "Дмитрий Соколов", "+7 (900) 123-45-08", BookingStatus.Completed),
            Demo("DEMO09", tables[7], today.AddDays(-6), "16:00", 90, 2, "Татьяна Попова", "+7 (900) 123-45-09", BookingStatus.Completed),
            Demo("DEMO10", tables[6], today.AddDays(-8), "19:00", 120, 4, "Алексей Васильев", "+7 (900) 123-45-10", BookingStatus.Completed),
            Demo("DEMO11", tables[8], today.AddDays(1), "19:00", 120, 2, "Виктор Зайцев", "+7 (900) 123-45-11", BookingStatus.Confirmed, email: "zaytsev@example.com")
        };

        db.Bookings.AddRange(demoBookings);
        db.SaveChanges();
    }

    private static Booking Demo(
        string code,
        RestaurantTable table,
        DateOnly date,
        string startTime,
        int durationMinutes,
        int guests,
        string guestName,
        string phone,
        BookingStatus status,
        string? comment = null,
        string? email = null)
    {
        var time = TimeOnly.ParseExact(startTime, "HH:mm", CultureInfo.InvariantCulture);
        var startAt = date.ToDateTime(time);
        return new Booking
        {
            Code = code,
            TableId = table.Id,
            GuestName = guestName,
            Phone = phone,
            Email = email,
            Comment = comment,
            GuestsCount = guests,
            StartAt = startAt,
            EndAt = startAt.AddMinutes(durationMinutes),
            Status = status,
            CreatedAt = DateTime.Now.AddDays(-10).AddMinutes(table.Number).AddMinutes(guests)
        };
    }
}
