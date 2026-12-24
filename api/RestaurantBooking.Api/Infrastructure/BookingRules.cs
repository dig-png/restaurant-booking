using System.Globalization;

namespace RestaurantBooking.Api.Infrastructure;

public static class BookingRules
{
    public const int OpeningHour = 10;
    public const int ClosingHour = 23;
    public const int DefaultDurationMinutes = 120;
    public const int MinDurationMinutes = 60;
    public const int MaxDurationMinutes = 240;
    public const int DurationStepMinutes = 30;
    public const int StartStepMinutes = 30;
    public const int MaxGuests = 20;
    public const int MinTableCapacity = 1;
    public const int MaxTableCapacity = 20;
    public const int MaxTableNumber = 999;

    public const string DateFormat = "yyyy-MM-dd";
    public const string TimeFormat = "HH:mm";

    public static bool TryParseDate(string? value, out DateOnly date) =>
        DateOnly.TryParseExact(value, DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

    public static bool TryParseTime(string? value, out TimeOnly time) =>
        TimeOnly.TryParseExact(value, TimeFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out time);

    /// <summary>
    /// Проверяет дату, время начала и длительность брони по правилам ресторана.
    /// Возвращает текст ошибки или null, если всё корректно.
    /// </summary>
    public static string? ValidateSlot(
        DateOnly date,
        TimeOnly startTime,
        int durationMinutes,
        out DateTime startAt,
        out DateTime endAt,
        bool checkPast = true)
    {
        startAt = default;
        endAt = default;

        if (durationMinutes < MinDurationMinutes
            || durationMinutes > MaxDurationMinutes
            || durationMinutes % DurationStepMinutes != 0)
        {
            return "Длительность брони должна быть от 1 до 4 часов с шагом 30 минут.";
        }

        if (startTime.Minute % StartStepMinutes != 0 || startTime.Second != 0)
        {
            return "Время начала должно быть указано с шагом 30 минут (например, 19:00 или 19:30).";
        }

        var opening = new TimeOnly(OpeningHour, 0);
        var closing = new TimeOnly(ClosingHour, 0);
        startAt = date.ToDateTime(startTime);
        endAt = startAt.AddMinutes(durationMinutes);

        if (startTime < opening || startTime >= closing)
        {
            return $"Ресторан принимает гостей с {OpeningHour}:00 до {ClosingHour}:00. Выберите время начала в пределах графика работы.";
        }

        if (TimeOnly.FromDateTime(endAt) > closing || endAt.Date != startAt.Date)
        {
            return $"Бронь должна заканчиваться не позже {ClosingHour}:00. Уменьшите длительность или выберите более раннее время.";
        }

        if (checkPast && startAt <= DateTime.Now)
        {
            return "Нельзя забронировать столик на прошедшее время.";
        }

        return null;
    }

    public static string DigitsOnly(string? value) =>
        new string((value ?? string.Empty).Where(char.IsDigit).ToArray());

    /// <summary>
    /// Сравнивает телефоны по цифрам; последние 10 цифр должны совпадать,
    /// чтобы номера вида 8 900 123-45-67 и +7 900 123-45-67 считались одинаковыми.
    /// </summary>
    public static bool PhoneMatches(string? stored, string? provided)
    {
        var a = DigitsOnly(stored);
        var b = DigitsOnly(provided);
        if (a.Length == 0 || b.Length == 0)
        {
            return false;
        }

        if (a == b)
        {
            return true;
        }

        return a.Length >= 10 && b.Length >= 10 && a[^10..] == b[^10..];
    }
}
