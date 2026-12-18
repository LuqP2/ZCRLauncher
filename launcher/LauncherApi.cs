using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;

namespace ZaccariaClube;

internal sealed class LauncherApi(string origin, string? token = null)
{
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(12),
    };

    public string Origin { get; } = new Uri(origin).GetLeftPart(UriPartial.Authority);
    public static string NewProof() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    public static bool ValidOrigin(string value) => Uri.TryCreate(value, UriKind.Absolute, out var uri)
        && (uri.Scheme == "https" || (uri.IsLoopback && uri.Scheme == "http"))
        && uri.UserInfo.Length == 0 && uri.AbsolutePath == "/" && uri.Query.Length == 0 && uri.Fragment.Length == 0;

    public async Task<Pairing> PairAsync(string proof, CancellationToken cancel)
    {
        using var response = await SendAsync(HttpMethod.Post, "pair", new { proof }, cancel);
        return await ReadAsync<Pairing>(response, cancel);
    }

    public async Task<TokenResponse?> TokenAsync(string proof, CancellationToken cancel)
    {
        using var response = await SendAsync(HttpMethod.Post, "token", new { proof }, cancel);
        return response.StatusCode == HttpStatusCode.Accepted ? null : await ReadAsync<TokenResponse>(response, cancel);
    }

    public async Task<RemotePlayer> MeAsync(CancellationToken cancel)
    {
        using var response = await SendAsync(HttpMethod.Get, "me", null, cancel);
        return await ReadAsync<RemotePlayer>(response, cancel);
    }

    public async Task<FavoritesResponse> FavoriteAsync(string slug, bool active, CancellationToken cancel)
    {
        using var response = await SendAsync(HttpMethod.Post, "favorites", new { slug, active }, cancel);
        return await ReadAsync<FavoritesResponse>(response, cancel);
    }

    public async Task SubmitAsync(GameSession session, CancellationToken cancel)
    {
        using var response = await SendAsync(HttpMethod.Post, "sessions", session, cancel);
        response.EnsureSuccessStatusCode();
    }

    public async Task UnlinkAsync(CancellationToken cancel)
    {
        using var response = await SendAsync(HttpMethod.Delete, "me", null, cancel);
        if (response.StatusCode != HttpStatusCode.Unauthorized) response.EnsureSuccessStatusCode();
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string operation, object? body, CancellationToken cancel)
    {
        using var request = new HttpRequestMessage(method, $"{Origin}/api/launcher/{operation}");
        if (token is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null) request.Content = JsonContent.Create(body);
        return await Client.SendAsync(request, cancel);
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response, CancellationToken cancel)
    {
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<T>(cancellationToken: cancel)
            ?? throw new JsonException("The server returned an empty response.");
    }
}
