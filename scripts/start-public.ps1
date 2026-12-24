<#
.SYNOPSIS
    Открывает сайт «Уютный двор» в интернет: backend + туннель Cloudflare + пересборка GitHub Pages.

.DESCRIPTION
    1. Проверяет backend на http://localhost:5080 (если не запущен — поднимает его).
    2. Запускает туннель Cloudflare (cloudflared tunnel --url http://localhost:5080)
       и получает публичный адрес вида https://...trycloudflare.com.
    3. Записывает адрес в переменную репозитория PUBLIC_API_URL.
    4. Запускает workflow пересборки GitHub Pages — сайт начинает
       обращаться к API по новому адресу.

.EXAMPLE
    .\scripts\start-public.ps1
    .\scripts\start-public.ps1 -Wait   # дождаться завершения пересборки Pages
#>
[CmdletBinding()]
param(
    # Дождаться завершения workflow пересборки GitHub Pages
    [switch]$Wait
)

$ErrorActionPreference = 'Stop'

$repoRoot  = Split-Path -Parent $PSScriptRoot
$apiDir    = Join-Path $repoRoot 'api\RestaurantBooking.Api'
$apiUrl    = 'http://localhost:5080'
$repo      = 'dig-png/restaurant-booking'
$siteUrl   = 'https://dig-png.github.io/restaurant-booking/'
$tunnelLog = Join-Path $env:TEMP 'uyutny-dvor-cloudflared.log'
$tunnelErr = "$tunnelLog.err"

function Test-Backend {
    try {
        $r = Invoke-WebRequest -Uri "$apiUrl/api/health" -UseBasicParsing -TimeoutSec 5
        return $r.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Resolve-Cloudflared {
    # 1) Уже в PATH
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    # 2) PATH устарел (установлен, но сессия ещё не видит) — обновляем из реестра
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [Environment]::GetEnvironmentVariable('Path', 'User')
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    # 3) Известные пути установки
    $known = @(
        'C:\Program Files (x86)\cloudflared\cloudflared.exe',
        'C:\Program Files\cloudflared\cloudflared.exe',
        (Join-Path $env:LOCALAPPDATA 'cloudflared\cloudflared.exe')
    )
    foreach ($path in $known) {
        if (Test-Path $path) { return $path }
    }

    # 4) Нигде не найден — устанавливаем
    Write-Host 'cloudflared не найден — устанавливаю через winget…' -ForegroundColor Yellow
    winget install -e --id Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements --silent
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [Environment]::GetEnvironmentVariable('Path', 'User')
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    # Запасной вариант: прямая загрузка с GitHub
    $dir = Join-Path $env:LOCALAPPDATA 'cloudflared'
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $exe = Join-Path $dir 'cloudflared.exe'
    Write-Host 'Скачиваю cloudflared.exe…' -ForegroundColor Yellow
    Invoke-WebRequest `
        -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' `
        -OutFile $exe
    return $exe
}

# ── 1. Backend ─────────────────────────────────────────────────────────────
if (-not (Test-Backend)) {
    Write-Host 'Запускаю backend (dotnet run)…' -ForegroundColor Cyan
    Start-Process -FilePath 'dotnet' -ArgumentList 'run', '--no-launch-profile', '--urls', $apiUrl `
        -WorkingDirectory $apiDir -WindowStyle Minimized
    $deadline = (Get-Date).AddSeconds(120)
    while (-not (Test-Backend) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 3 }
    if (-not (Test-Backend)) { throw 'Backend не поднялся за 120 секунд.' }
}
Write-Host "Backend работает на $apiUrl" -ForegroundColor Green

# ── 2. cloudflared ─────────────────────────────────────────────────────────
$cloudflaredExe = Resolve-Cloudflared
if (-not $cloudflaredExe -or -not (Test-Path $cloudflaredExe)) {
    throw 'Не удалось найти или установить cloudflared. Вручную: winget install Cloudflare.cloudflared'
}

# Останавливаем старый туннель (если есть), чтобы не плодить дубликаты
$old = Get-Process cloudflared -ErrorAction SilentlyContinue
if ($old) {
    Write-Host 'Останавливаю существующий туннель cloudflared…' -ForegroundColor Yellow
    $old | Stop-Process -Force
    Start-Sleep -Seconds 2
}

# ── 3. Туннель и его адрес ─────────────────────────────────────────────────
Remove-Item $tunnelLog, $tunnelErr -Force -ErrorAction SilentlyContinue
# --protocol http2: QUIC (UDP) часто режется провайдерами — HTTP/2 по TCP
# работает стабильнее.
$tunnel = Start-Process -FilePath $cloudflaredExe `
    -ArgumentList 'tunnel', '--url', $apiUrl, '--protocol', 'http2' `
    -RedirectStandardOutput $tunnelLog -RedirectStandardError $tunnelErr `
    -WindowStyle Hidden -PassThru

$tunnelUrl = $null
$deadline = (Get-Date).AddSeconds(60)
while ((Get-Date) -lt $deadline -and -not $tunnelUrl) {
    Start-Sleep -Seconds 2
    if ($tunnel.HasExited) { break }
    foreach ($file in @($tunnelLog, $tunnelErr)) {
        if (-not (Test-Path $file)) { continue }
        $text = Get-Content -Path $file -Raw -ErrorAction SilentlyContinue
        if ($text) {
            $match = [regex]::Match($text, 'https://[a-zA-Z0-9\-]+\.trycloudflare\.com')
            if ($match.Success) { $tunnelUrl = $match.Value; break }
        }
    }
}
if (-not $tunnelUrl) {
    throw "Не удалось получить адрес туннеля. См. лог: $tunnelErr"
}

# ── 4. Проверка туннеля ────────────────────────────────────────────────────
try {
    Invoke-WebRequest -Uri "$tunnelUrl/api/health" -UseBasicParsing -TimeoutSec 20 | Out-Null
    Write-Host "Туннель работает: $tunnelUrl" -ForegroundColor Green
} catch {
    Write-Warning 'Туннель не ответил на первую проверку — возможно, ещё прогревается; продолжаю.'
}

# ── 5. Переменная репозитория + пересборка Pages ───────────────────────────
try {
    gh variable set PUBLIC_API_URL --repo $repo --body $tunnelUrl
} catch {
    throw "Не удалось обновить PUBLIC_API_URL: $($_.Exception.Message). Проверьте gh auth status."
}
Write-Host 'Переменная PUBLIC_API_URL обновлена.' -ForegroundColor Green

gh workflow run deploy.yml --repo $repo
Write-Host 'Запущена пересборка GitHub Pages (обычно 1–2 минуты).' -ForegroundColor Cyan

if ($Wait) {
    Start-Sleep -Seconds 5
    $runId = gh run list --repo $repo --workflow deploy.yml --limit 1 --json databaseId --jq '.[0].databaseId'
    if ($runId) {
        Write-Host 'Жду завершения пересборки…' -ForegroundColor Cyan
        gh run watch $runId --repo $repo --exit-status --compact --interval 5
    }
}

Write-Host ''
Write-Host '══ Публичный доступ открыт ══' -ForegroundColor Cyan
Write-Host "  Туннель (API): $tunnelUrl"
Write-Host "  Сайт:          $siteUrl"
Write-Host ''
Write-Host 'Важно:' -ForegroundColor Yellow
Write-Host '  • Сайт работает, только пока этот компьютер включён, а backend и туннель запущены.'
Write-Host '  • При перезапуске туннеля адрес меняется — снова запустите этот скрипт,'
Write-Host '    он автоматически обновит адрес на сайте.'
Write-Host "  • Лог туннеля: $tunnelErr"
