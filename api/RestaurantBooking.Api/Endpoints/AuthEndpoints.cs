using System.Security.Claims;
using RestaurantBooking.Api.Contracts;
using RestaurantBooking.Api.Services;

namespace RestaurantBooking.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/admin").WithTags("Админ: авторизация");

        group.MapPost("/login", (LoginRequest request, IConfiguration configuration, TokenService tokenService) =>
        {
            var adminUsername = configuration["Admin:Username"] ?? string.Empty;
            var adminPassword = configuration["Admin:Password"] ?? string.Empty;

            var username = (request.Username ?? string.Empty).Trim();
            var password = request.Password ?? string.Empty;

            if (!string.Equals(username, adminUsername, StringComparison.Ordinal)
                || !string.Equals(password, adminPassword, StringComparison.Ordinal))
            {
                return Results.Json(
                    new ApiError("Неверный логин или пароль."),
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            var (token, expiresAt) = tokenService.CreateToken(adminUsername);
            return Results.Ok(new LoginResponse(token, adminUsername, expiresAt));
        })
        .AllowAnonymous()
        .WithName("AdminLogin")
        .WithSummary("Вход администратора")
        .WithDescription("Возвращает JWT-токен для доступа к защищённым эндпоинтам администратора.")
        .Produces<LoginResponse>()
        .Produces<ApiError>(StatusCodes.Status401Unauthorized);

        group.MapGet("/me", (ClaimsPrincipal user) =>
            Results.Ok(new AdminInfoResponse(user.Identity?.Name ?? "admin")))
        .RequireAuthorization("AdminOnly")
        .WithName("AdminMe")
        .WithSummary("Текущий администратор")
        .Produces<AdminInfoResponse>()
        .Produces(StatusCodes.Status401Unauthorized);
    }
}
