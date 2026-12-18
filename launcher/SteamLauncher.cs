using System.Diagnostics;
using System.Globalization;
using System.IO;
using Microsoft.Win32;

namespace ZaccariaClube;

internal sealed class SteamLauncher(
    Func<string?>? findSteam = null,
    string gameProcess = "ZaccariaPinball")
{
    public async Task<GameSession> RunAsync(Table table, Action started, CancellationToken cancellation)
    {
        using var running = FindGame();
        if (running is not null) throw new SteamLaunchException("Close Zaccaria Pinball before opening another table through the launcher.", "Feche o Zaccaria Pinball antes de abrir outra mesa pelo launcher.");
        var steam = (findSteam ?? FindSteam)() ?? throw new SteamLaunchException("The Steam client could not be found.", "O cliente Steam não foi encontrado.");
        var command = new ProcessStartInfo(steam) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(steam)! };
        foreach (var argument in new[] { "-applaunch", "444930", "-skipmenu", table.LaunchName })
            command.ArgumentList.Add(argument);
        using var request = Process.Start(command);
        using var game = await WaitForGameAsync(cancellation);
        var start = DateTime.UtcNow;
        started();
        await game.WaitForExitAsync(cancellation);
        if (game.ExitCode != 0 || DateTime.UtcNow - start < TimeSpan.FromSeconds(2))
            throw new SteamLaunchException("The game closed during startup. The session was discarded.", "O jogo foi encerrado durante a inicialização. A sessão foi descartada.");
        return new GameSession(Guid.NewGuid(), table.Slug, Format(start), Format(DateTime.UtcNow));
    }

    private Process? FindGame()
    {
        var processes = Process.GetProcessesByName(gameProcess);
        foreach (var process in processes.Skip(1)) process.Dispose();
        return processes.FirstOrDefault();
    }

    private async Task<Process> WaitForGameAsync(CancellationToken cancellation)
    {
        var timeout = Stopwatch.StartNew();
        while (timeout.Elapsed < TimeSpan.FromSeconds(50))
        {
            cancellation.ThrowIfCancellationRequested();
            if (FindGame() is { } process) return process;
            await Task.Delay(300, cancellation);
        }
        throw new SteamLaunchException("Steam did not start the game. Check that it is installed and the table is available.", "A Steam não iniciou o jogo. Confira se ele está instalado e se a mesa está disponível.");
    }

    private static string? FindSteam()
    {
        using var key = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam");
        var installed = key?.GetValue("SteamExe") as string;
        if (installed is not null && File.Exists(installed)) return Path.GetFullPath(installed);
        var fallback = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Steam", "steam.exe");
        return File.Exists(fallback) ? fallback : null;
    }

    private static string Format(DateTime date) => date.ToString("O", CultureInfo.InvariantCulture);
}
