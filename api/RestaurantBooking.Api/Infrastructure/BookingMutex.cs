namespace RestaurantBooking.Api.Infrastructure;

/// <summary>
/// Простая блокировка для операций изменения данных: сериализует проверку пересечений броней
/// и изменение столиков/зон, чтобы исключить гонки при одновременных запросах.
/// </summary>
public sealed class BookingMutex
{
    private readonly SemaphoreSlim _semaphore = new(1, 1);

    public async Task<IDisposable> AcquireAsync(CancellationToken cancellationToken = default)
    {
        await _semaphore.WaitAsync(cancellationToken);
        return new Releaser(_semaphore);
    }

    private sealed class Releaser(SemaphoreSlim semaphore) : IDisposable
    {
        private int _disposed;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) == 0)
            {
                semaphore.Release();
            }
        }
    }
}
