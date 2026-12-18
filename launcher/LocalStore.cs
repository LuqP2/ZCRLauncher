using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace ZaccariaClube;

internal sealed class LocalStore
{
    private readonly string directory;
    private readonly string connectionString;

    public LocalStore(string? workingDirectory = null)
    {
        directory = workingDirectory ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ZaccariaClube");
        Directory.CreateDirectory(directory);
        connectionString = new SqliteConnectionStringBuilder { DataSource = Path.Combine(directory, "launcher.db") }.ToString();
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            CREATE TABLE IF NOT EXISTS pending_sessions (
              origin text NOT NULL, player text NOT NULL, id text NOT NULL,
              table_slug text NOT NULL, started_at text NOT NULL, ended_at text NOT NULL,
              PRIMARY KEY(origin, player, id)
            );
            """;
        command.ExecuteNonQuery();
    }

    private string CredentialsPath => Path.Combine(directory, "device.dat");
    private string LanguagePath => Path.Combine(directory, "language.txt");

    public string Language() => File.Exists(LanguagePath) && File.ReadAllText(LanguagePath).Trim() == "pt-BR" ? "pt-BR" : "en";

    public void SetLanguage(string language) => File.WriteAllText(LanguagePath, language);

    public DeviceCredentials? Credentials()
    {
        if (!File.Exists(CredentialsPath)) return null;
        try
        {
            var data = ProtectedData.Unprotect(File.ReadAllBytes(CredentialsPath), null, DataProtectionScope.CurrentUser);
            return JsonSerializer.Deserialize<DeviceCredentials>(data);
        }
        catch (CryptographicException) { return null; }
        catch (JsonException) { return null; }
    }

    public void SetCredentials(DeviceCredentials credentials)
    {
        var data = ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(credentials), null, DataProtectionScope.CurrentUser);
        var temp = CredentialsPath + ".tmp";
        File.WriteAllBytes(temp, data);
        File.Move(temp, CredentialsPath, true);
    }

    public void ClearCredentials() => File.Delete(CredentialsPath);

    public void Queue(DeviceCredentials credentials, GameSession session)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT OR IGNORE INTO pending_sessions(origin, player, id, table_slug, started_at, ended_at)
            VALUES ($origin, $player, $id, $table, $started, $ended)
            """;
        Account(command, credentials);
        command.Parameters.AddWithValue("$id", session.Id.ToString());
        command.Parameters.AddWithValue("$table", session.TableSlug);
        command.Parameters.AddWithValue("$started", session.StartedAt);
        command.Parameters.AddWithValue("$ended", session.EndedAt);
        command.ExecuteNonQuery();
    }

    public List<GameSession> Pending(DeviceCredentials credentials)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT id, table_slug, started_at, ended_at FROM pending_sessions
            WHERE origin = $origin AND player = $player ORDER BY ended_at
            """;
        Account(command, credentials);
        using var reader = command.ExecuteReader();
        var sessions = new List<GameSession>();
        while (reader.Read())
            sessions.Add(new GameSession(Guid.Parse(reader.GetString(0)), reader.GetString(1), reader.GetString(2), reader.GetString(3)));
        return sessions;
    }

    public void Complete(DeviceCredentials credentials, Guid id)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM pending_sessions WHERE origin = $origin AND player = $player AND id = $id";
        Account(command, credentials);
        command.Parameters.AddWithValue("$id", id.ToString());
        command.ExecuteNonQuery();
    }

    private SqliteConnection Open()
    {
        var connection = new SqliteConnection(connectionString);
        connection.Open();
        return connection;
    }

    private static void Account(SqliteCommand command, DeviceCredentials credentials)
    {
        command.Parameters.AddWithValue("$origin", credentials.Origin);
        command.Parameters.AddWithValue("$player", credentials.PlayerId);
    }
}
