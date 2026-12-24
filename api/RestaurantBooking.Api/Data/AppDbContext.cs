using Microsoft.EntityFrameworkCore;
using RestaurantBooking.Api.Models;

namespace RestaurantBooking.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Zone> Zones => Set<Zone>();
    public DbSet<RestaurantTable> Tables => Set<RestaurantTable>();
    public DbSet<Booking> Bookings => Set<Booking>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Zone>(entity =>
        {
            entity.Property(z => z.Name).IsRequired().HasMaxLength(60);
            entity.Property(z => z.Description).HasMaxLength(200);
            entity.HasIndex(z => z.Name).IsUnique();
        });

        modelBuilder.Entity<RestaurantTable>(entity =>
        {
            entity.ToTable("Tables");
            entity.Property(t => t.Description).HasMaxLength(200);
            entity.HasIndex(t => t.Number).IsUnique();
            entity.HasOne(t => t.Zone)
                .WithMany(z => z.Tables)
                .HasForeignKey(t => t.ZoneId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Booking>(entity =>
        {
            entity.Property(b => b.Code).IsRequired().HasMaxLength(12);
            entity.HasIndex(b => b.Code).IsUnique();
            entity.Property(b => b.GuestName).IsRequired().HasMaxLength(100);
            entity.Property(b => b.Phone).IsRequired().HasMaxLength(30);
            entity.Property(b => b.Email).HasMaxLength(120);
            entity.Property(b => b.Comment).HasMaxLength(500);
            entity.Property(b => b.Status).HasConversion<string>().HasMaxLength(20);

            entity.HasOne(b => b.Table)
                .WithMany(t => t.Bookings)
                .HasForeignKey(b => b.TableId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(b => new { b.TableId, b.StartAt, b.EndAt });
        });
    }
}
