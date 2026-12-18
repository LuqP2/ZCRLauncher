param(
    [string]$ServerUrl = "http://localhost:3000"
)

$ErrorActionPreference = "Stop"
$origin = [Uri]$ServerUrl
if (!$origin.IsAbsoluteUri -or ($origin.Scheme -ne "https" -and !($origin.IsLoopback -and $origin.Scheme -eq "http")) -or
    $origin.AbsolutePath -ne "/" -or $origin.UserInfo -or $origin.Query -or $origin.Fragment) {
    throw "Use the website's HTTPS origin or a local HTTP address."
}

$root = Split-Path -Parent $PSScriptRoot
$project = Join-Path $root 'launcher\ZaccariaClube.csproj'
$destination = Join-Path $root 'dist'
$publish = Join-Path $destination 'launcher-win-x64'
dotnet publish $project -c Release -r win-x64 --self-contained true -o $publish --nologo
if ($LASTEXITCODE -ne 0) { throw "The launcher build failed." }

Set-Content -LiteralPath (Join-Path $publish 'server-url.txt') -Value $origin.GetLeftPart([UriPartial]::Authority) -Encoding utf8NoBOM
$archive = Join-Path $destination 'zaccaria-clube-win-x64.zip'
Compress-Archive -Path (Join-Path $publish '*') -DestinationPath $archive -Force
Get-FileHash -LiteralPath $archive -Algorithm SHA256
