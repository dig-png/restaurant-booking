using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace RestaurantBooking.Api.Services;

public class TokenService(IConfiguration configuration)
{
    public (string Token, DateTime ExpiresAt) CreateToken(string username)
    {
        var key = configuration["Jwt:Key"]
            ?? throw new InvalidOperationException("Не задан параметр конфигурации Jwt:Key.");
        var issuer = configuration["Jwt:Issuer"] ?? "RestaurantBooking.Api";
        var audience = configuration["Jwt:Audience"] ?? "RestaurantBooking.Web";
        var expiresHours = configuration.GetValue<int?>("Jwt:ExpiresHours") ?? 8;
        if (expiresHours <= 0)
        {
            expiresHours = 8;
        }

        var expiresAt = DateTime.UtcNow.AddHours(expiresHours);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, username),
            new(ClaimTypes.Name, username),
            new(ClaimTypes.Role, "Admin"),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
            SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expiresAt,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(token), expiresAt);
    }
}
