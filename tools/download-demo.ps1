$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$demo = Join-Path $root '.demo'
$downloads = Join-Path $demo 'downloads'
[IO.Directory]::CreateDirectory($downloads) | Out-Null
$phpArchive = Join-Path $downloads 'php.zip'
$phpHash = '534399107056313246f424adbbb7937337e40fbbf6aa7bc26287ba9cfd2e4a2a'
if (-not (Test-Path -LiteralPath $phpArchive)) {
    Invoke-WebRequest 'https://downloads.php.net/~windows/releases/php-8.3.33-nts-Win32-vs16-x64.zip' -OutFile $phpArchive
}
if ((Get-FileHash -LiteralPath $phpArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $phpHash) { throw 'PHP checksum mismatch' }
$phpRoot = Join-Path $demo 'php'
if (-not (Test-Path -LiteralPath (Join-Path $phpRoot 'php.exe'))) { Expand-Archive -LiteralPath $phpArchive -DestinationPath $phpRoot }
$wikiArchive = Join-Path $downloads 'mediawiki.tar.gz'
if (-not (Test-Path -LiteralPath $wikiArchive)) {
    Invoke-WebRequest 'https://releases.wikimedia.org/mediawiki/1.43/mediawiki-1.43.9.tar.gz' -OutFile $wikiArchive
}
if (-not (Test-Path -LiteralPath (Join-Path $demo 'mediawiki-1.43.9/maintenance/run.php'))) {
    tar -xzf $wikiArchive -C $demo
    if ($LASTEXITCODE -ne 0) { throw 'MediaWiki extraction failed' }
}
$extensionPath = (Join-Path $phpRoot 'ext').Replace('\','/')
@("extension_dir=`"$extensionPath`"",'extension=mbstring','extension=intl','extension=pdo_sqlite','extension=sqlite3','extension=fileinfo','extension=openssl','extension=gd','memory_limit=512M','max_execution_time=120','date.timezone=Asia/Shanghai') | Set-Content -LiteralPath (Join-Path $phpRoot 'php.ini')
Write-Output 'Local dependencies ready. Run: node tools/setup-demo.mjs'
