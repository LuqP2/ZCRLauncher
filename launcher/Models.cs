using System.IO;
using System.Reflection;
using System.Text.Json;

namespace ZaccariaClube;

internal record Table(string Slug, string Name, string LaunchName, string Variant, string SteamUrl, bool Free)
{
    public static Table[] Catalog()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("ZaccariaClube.Tables.json")
            ?? throw new IOException("The bundled table catalog is missing.");
        return JsonSerializer.Deserialize<Table[]>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? [];
    }
}

internal record GameSession(Guid Id, string TableSlug, string StartedAt, string EndedAt);
internal record DeviceCredentials(string Origin, string Token, string PlayerId);
internal record Pairing(string Code, string VerificationUrl);
internal record TokenResponse(string Token, string PlayerId);
internal record RemotePlayer(string Id, string Name, string[] Favorites);
internal record FavoritesResponse(string[] Favorites);
internal sealed class SteamLaunchException(string english, string portuguese) : InvalidOperationException(english)
{
    public string Portuguese { get; } = portuguese;
}
