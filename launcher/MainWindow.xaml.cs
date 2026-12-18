using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Threading;

namespace ZaccariaClube;

public partial class MainWindow : Window
{
    private readonly LocalStore store = new();
    private readonly SteamLauncher steam = new();
    private readonly Table[] tables = Table.Catalog();
    private readonly CancellationTokenSource lifetime = new();
    private readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromSeconds(20) };
    private HashSet<string> favorites = [];
    private DeviceCredentials? credentials;
    private bool playing;
    private bool pairing;
    private bool syncing;
    private bool accountChanging;
    private bool editingFavorite;
    private int favoriteVersion;
    private string language = "en";
    private string? accountName;
    private (string English, string Portuguese) status = ("", "");

    private record TableItem(Table Table, bool Favorite, string Description);

    public MainWindow()
    {
        InitializeComponent();
        credentials = store.Credentials();
        var bundledOrigin = Path.Combine(AppContext.BaseDirectory, "server-url.txt");
        OriginField.Text = credentials?.Origin ?? Environment.GetEnvironmentVariable("ZACCARIA_CLUBE_URL")
            ?? (File.Exists(bundledOrigin) ? File.ReadAllText(bundledOrigin).Trim() : "http://localhost:3000");
        language = store.Language();
        LanguagePicker.SelectedIndex = language == "pt-BR" ? 1 : 0;
        ApplyLanguage();
        timer.Tick += async (_, _) => await SyncAsync();
        Loaded += async (_, _) => { timer.Start(); await SyncAsync(); };
        Closed += (_, _) => { timer.Stop(); lifetime.Cancel(); };
    }

    private TableItem? Selection => TableList?.SelectedItem as TableItem;
    private LauncherApi? Api => credentials is { } linked ? new LauncherApi(linked.Origin, linked.Token) : null;

    private string T(string english, string portuguese) => language == "pt-BR" ? portuguese : english;

    private void ChangeLanguage(object sender, SelectionChangedEventArgs e)
    {
        if (LanguagePicker.SelectedItem is not ComboBoxItem { Tag: string selected } || selected == language) return;
        language = selected;
        ApplyLanguage();
        store.SetLanguage(language);
    }

    private void ApplyLanguage()
    {
        Language = XmlLanguage.GetLanguage(language);
        Title = BrandText.Text = T("Zaccaria Club", "Zaccaria Clube");
        SubtitleText.Text = T("Launcher for Zaccaria Pinball", "Launcher para Zaccaria Pinball");
        OpenSiteButton.Content = T("Open website", "Abrir site");
        OriginField.ToolTip = T("Website address", "Endereço do site");
        CodeLabel.Text = T("Code to enter in your browser", "Código para confirmar no navegador");
        FavoritesOnly.Content = T("Favorites only", "Só favoritas");
        SearchField.ToolTip = T("Search by name or variant", "Buscar por nome ou variante");
        PlayButton.Content = T("Play", "Jogar");
        AutomationProperties.SetName(LanguagePicker, T("Language", "Idioma"));
        AutomationProperties.SetName(OriginField, T("Website address", "Endereço do site"));
        AutomationProperties.SetName(CodeText, T("Launcher code", "Código do launcher"));
        AutomationProperties.SetName(SearchField, T("Search tables", "Buscar mesas"));
        AutomationProperties.SetName(TableList, T("Tables", "Mesas"));
        StatusText.Text = T(status.English, status.Portuguese);
        FilterTables();
        UpdateAccount();
    }

    private void SetStatus(string english, string portuguese)
    {
        status = (english, portuguese);
        StatusText.Text = T(english, portuguese);
    }

    private string Variant(Table table) => table.Variant == "classic" ? T("Classic", "Clássica") : "Deluxe";

    private void Filter(object sender, RoutedEventArgs e) => FilterTables();

    private void FilterTables()
    {
        if (TableList is null || FavoritesOnly is null || SearchField is null) return;
        var slug = Selection?.Table.Slug;
        var term = SearchField.Text.Trim();
        var rows = tables.Where(table => (FavoritesOnly.IsChecked != true || favorites.Contains(table.Slug))
                && $"{table.Name} {Variant(table)}".Contains(term, StringComparison.CurrentCultureIgnoreCase))
            .Select(table => new TableItem(table, favorites.Contains(table.Slug),
                Variant(table) + (table.Free ? T(" · Free", " · Gratuita") : "")
                + (favorites.Contains(table.Slug) ? T(" · Favorited", " · Favorita") : ""))).ToArray();
        TableList.ItemsSource = rows;
        TableList.SelectedItem = rows.FirstOrDefault(row => row.Table.Slug == slug) ?? rows.FirstOrDefault();
        UpdateButtons();
    }

    private void SelectionChanged(object sender, RoutedEventArgs e) => UpdateButtons();

    private void UpdateButtons()
    {
        if (PlayButton is null || FavoriteButton is null) return;
        PlayButton.IsEnabled = !playing && !pairing && !accountChanging && Selection is not null;
        FavoriteButton.IsEnabled = credentials is not null && !editingFavorite && !accountChanging && Selection is not null;
        FavoriteButton.Content = Selection?.Favorite == true ? T("Unfavorite", "Desfavoritar") : T("Favorite", "Favoritar");
        AccountButton.IsEnabled = !playing && !pairing && !accountChanging;
    }

    private void UpdateAccount(string? name = null)
    {
        accountName = credentials is null ? null : name ?? accountName;
        AccountText.Text = credentials is null ? T("Steam account not linked yet", "Conta Steam ainda não vinculada")
            : accountName is null ? T("Steam account linked", "Conta Steam vinculada") : T($"Connected as {accountName}", $"Conectado como {accountName}");
        AccountButton.Content = credentials is null ? T("Link Steam", "Vincular Steam") : T("Unlink", "Desvincular");
        OriginField.IsEnabled = credentials is null && !pairing;
        UpdateButtons();
    }

    private async void ChangeAccount(object sender, RoutedEventArgs e)
    {
        if (Api is { } authenticated)
        {
            accountChanging = true;
            UpdateButtons();
            try
            {
                await authenticated.UnlinkAsync(lifetime.Token);
                store.ClearCredentials();
                credentials = null;
                favorites.Clear();
                FilterTables();
                SetStatus("Launcher unlinked.", "Launcher desvinculado.");
            }
            catch (Exception exception) when (NetworkError(exception)) { SetStatus("Could not unlink the launcher. Check your connection.", "Não foi possível desvincular. Confira a conexão."); }
            finally
            {
                accountChanging = false;
                UpdateAccount();
            }
            return;
        }

        var origin = OriginField.Text.Trim();
        if (!LauncherApi.ValidOrigin(origin))
        {
            SetStatus("Enter the HTTPS website address or a local server address.", "Informe o endereço HTTPS do site ou um servidor local.");
            return;
        }
        pairing = true;
        UpdateAccount();
        var api = new LauncherApi(origin);
        var proof = LauncherApi.NewProof();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
        deadline.CancelAfter(TimeSpan.FromMinutes(10));
        try
        {
            var response = await api.PairAsync(proof, deadline.Token);
            CodeText.Text = response.Code;
            CodePanel.Visibility = Visibility.Visible;
            SetStatus("Confirm the code in your browser.", "Confirme o código no navegador.");
            OpenUrl($"{api.Origin}/vincular");
            while (!deadline.IsCancellationRequested)
            {
                await Task.Delay(TimeSpan.FromSeconds(3), deadline.Token);
                TokenResponse? result;
                try { result = await api.TokenAsync(proof, deadline.Token); }
                catch (HttpRequestException failed) when (failed.StatusCode is null || (int)failed.StatusCode >= 500) { continue; }
                if (result is null) continue;
                var linked = new DeviceCredentials(api.Origin, result.Token, result.PlayerId);
                store.SetCredentials(linked);
                credentials = linked;
                SetStatus("Launcher linked.", "Launcher vinculado.");
                break;
            }
        }
        catch (HttpRequestException exception) when (exception.StatusCode == HttpStatusCode.Gone)
        {
            SetStatus("The code expired. Generate a new one.", "O código expirou. Gere um novo código.");
        }
        catch (OperationCanceledException)
        {
            SetStatus("Linking was interrupted. Generate a new code.", "O vínculo foi interrompido. Gere um novo código.");
        }
        catch (Exception exception) when (NetworkError(exception) || exception is Win32Exception or IOException)
        {
            SetStatus("Could not link the launcher. Check the address and your connection.", "Não foi possível vincular o launcher. Confira o endereço e a conexão.");
        }
        finally
        {
            pairing = false;
            CodePanel.Visibility = Visibility.Collapsed;
            UpdateAccount();
        }
        await SyncAsync();
    }

    private async void Play(object sender, RoutedEventArgs e)
    {
        if (playing || pairing || accountChanging || Selection is not { } selected) return;
        playing = true;
        UpdateButtons();
        var account = credentials;
        try
        {
            SetStatus($"Opening {selected.Table.Name} through Steam…", $"Abrindo {selected.Table.Name} pela Steam…");
            var session = await steam.RunAsync(selected.Table,
                () => SetStatus($"Session started on {selected.Table.Name}.", $"Sessão aberta em {selected.Table.Name}."), lifetime.Token);
            if (account is null) { SetStatus("Session ended. Link Steam to log future sessions.", "Sessão encerrada. Vincule a Steam para registrar as próximas."); return; }
            store.Queue(account, session);
            SetStatus("Session recorded. Syncing…", "Sessão registrada. Sincronizando…");
            await SyncAsync();
        }
        catch (OperationCanceledException) when (lifetime.IsCancellationRequested) { }
        catch (SteamLaunchException exception) { SetStatus(exception.Message, exception.Portuguese); }
        catch (Exception exception) when (exception is InvalidOperationException or Win32Exception or IOException or Microsoft.Data.Sqlite.SqliteException)
        {
            SetStatus("Could not open the game or save the session.", "Não foi possível abrir o jogo ou salvar a sessão.");
        }
        finally { playing = false; UpdateButtons(); }
    }

    private async void Favorite(object sender, RoutedEventArgs e)
    {
        if (Selection is not { } selected || Api is not { } api || credentials is not { } account || accountChanging) return;
        var accountToken = account.Token;
        editingFavorite = true;
        UpdateButtons();
        try
        {
            var result = await api.FavoriteAsync(selected.Table.Slug, !selected.Favorite, lifetime.Token);
            if (credentials?.Token == accountToken)
            {
                favoriteVersion++;
                favorites = result.Favorites.ToHashSet();
                FilterTables();
            }
        }
        catch (Exception exception) when (NetworkError(exception)) { SetStatus("Could not update favorites. Check your connection.", "Não foi possível atualizar os favoritos. Confira a conexão."); }
        finally { editingFavorite = false; UpdateButtons(); }
    }

    private async Task SyncAsync()
    {
        if (credentials is not { } account || Api is not { } api || syncing || accountChanging) return;
        syncing = true;
        var observedFavorites = favoriteVersion;
        try
        {
            var profile = await api.MeAsync(lifetime.Token);
            if (credentials != account) return;
            UpdateAccount(profile.Name);
            if (!editingFavorite && favoriteVersion == observedFavorites && !favorites.SetEquals(profile.Favorites))
            {
                favorites = profile.Favorites.ToHashSet();
                FilterTables();
            }
            var pending = store.Pending(account);
            foreach (var session in pending)
            {
                if (credentials != account) return;
                try { await api.SubmitAsync(session, lifetime.Token); }
                catch (HttpRequestException exception) when (exception.StatusCode == HttpStatusCode.UnprocessableEntity)
                {
                    store.Complete(account, session.Id);
                    SetStatus("The server rejected an invalid session.", "O servidor recusou uma sessão inválida.");
                    continue;
                }
                store.Complete(account, session.Id);
                SetStatus("Session synced.", "Sessão sincronizada.");
            }
        }
        catch (HttpRequestException exception) when (exception.StatusCode == HttpStatusCode.Unauthorized)
        {
            if (credentials == account)
            {
                store.ClearCredentials();
                credentials = null;
                favorites.Clear();
                UpdateAccount();
                FilterTables();
                SetStatus("Link the launcher again to send pending sessions.", "Vincule o launcher novamente para enviar as sessões pendentes.");
            }
        }
        catch (Exception exception) when (NetworkError(exception))
        {
            if (!lifetime.IsCancellationRequested) SetStatus("Server unavailable. Pending sessions will be retried.", "Servidor indisponível. As sessões pendentes serão reenviadas.");
        }
        finally { syncing = false; }
    }

    private void OpenSite(object sender, RoutedEventArgs e)
    {
        var origin = OriginField.Text.Trim();
        if (!LauncherApi.ValidOrigin(origin)) { SetStatus("Enter the website address.", "Informe o endereço do site."); return; }
        try { OpenUrl(origin); }
        catch (Win32Exception) { SetStatus($"Open {origin} in your browser.", $"Abra {origin} no navegador."); }
    }

    protected override void OnClosing(CancelEventArgs e)
    {
        if (playing)
            e.Cancel = MessageBox.Show(T("Closing now stops session tracking. Close the launcher?", "Fechar agora interrompe o registro da sessão. Fechar o launcher?"), T("Session in progress", "Sessão em andamento"),
                MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes;
        base.OnClosing(e);
    }

    private static void OpenUrl(string url) => Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    private static bool NetworkError(Exception exception) => exception is HttpRequestException or OperationCanceledException or JsonException;
}
