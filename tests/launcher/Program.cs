using System.Diagnostics;
using System.Text.Json;
using ZaccariaClube;

if (args.FirstOrDefault() == "-applaunch")
{
    if (args.Length != 4 || args[1] != "444930" || args[2] != "-skipmenu" ||
        args[3] is not ("Time Machine Deluxe" or "Time Machine")) return 2;
    await Task.Delay(TimeSpan.FromSeconds(4));
    return 0;
}

static void Check(bool result, string description)
{
    if (!result) throw new InvalidOperationException(description);
}

var fixture = Path.Combine(AppContext.BaseDirectory, "ZLFixture.exe");
File.Copy(Environment.ProcessPath!, fixture, overwrite: true);
if (args.FirstOrDefault() == "--session")
{
    var classic = Table.Catalog().Single(table => table.Slug == "time-machine");
    var launcher = new SteamLauncher(() => fixture, "ZLFixture");
    var captured = await launcher.RunAsync(classic, () => { }, CancellationToken.None);
    Console.WriteLine(JsonSerializer.Serialize(captured, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    return 0;
}
var directory = Path.Combine(AppContext.BaseDirectory, $"state-{Guid.NewGuid():N}");
var store = new LocalStore(directory);
Check(store.Language() == "en", "English should be the default.");
store.SetLanguage("pt-BR");
Check(new LocalStore(directory).Language() == "pt-BR", "The launcher should remember the selected language.");
var author = new DeviceCredentials("http://localhost:3000", "test-author", "10000000000001001");
var visitor = new DeviceCredentials(author.Origin, "test-visitor", "10000000000001002");
store.SetCredentials(author);
Check(new LocalStore(directory).Credentials() == author, "Falha ao recuperar a credencial protegida.");

var table = Table.Catalog().Single(table => table.Slug == "time-machine-deluxe");
var steam = new SteamLauncher(() => fixture, "ZLFixture");
var observed = false;
var session = await steam.RunAsync(table, () => observed = true, CancellationToken.None);
Check(observed && DateTimeOffset.Parse(session.EndedAt) > DateTimeOffset.Parse(session.StartedAt),
    "A sessão deve registrar a abertura e o encerramento do processo.");
Check(session.TableSlug == table.Slug, "Variante incorreta.");
store.Queue(author, session);
store.Queue(author, session);
var restored = new LocalStore(directory);
Check(restored.Pending(author).Single() == session, "O reenvio deve manter a mesma sessão após reiniciar o launcher.");
Check(restored.Pending(visitor).Count == 0, "A fila da sessão deve pertencer à conta original.");
Check(restored.Pending(author with { Origin = "https://beta.example" }).Count == 0,
    "A fila da sessão deve pertencer ao servidor original.");
restored.Complete(author, session.Id);
Check(restored.Pending(author).Count == 0, "A fila deve retirar a sessão confirmada.");

using var running = Process.Start(fixture, "-applaunch 444930 -skipmenu \"Time Machine Deluxe\"")!;
try
{
    await steam.RunAsync(table, () => { }, CancellationToken.None);
    throw new Exception("Uma segunda abertura foi aceita indevidamente.");
}
catch (SteamLaunchException exception) when (exception.Message.StartsWith("Close Zaccaria"))
{
    await running.WaitForExitAsync();
}

Console.WriteLine("Passed: English default, saved language, Steam arguments, table names with spaces, active game handling, process tracking, protected credentials, and persistent SQLite queue per account and server.");
return 0;
