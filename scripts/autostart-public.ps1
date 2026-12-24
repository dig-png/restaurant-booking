<#
.SYNOPSIS
    Обёртка автозапуска сайта «Уютный двор» при входе пользователя в Windows.

.DESCRIPTION
    Вызывается задачей планировщика «UyutnyDvorPublic» (триггер: вход пользователя;
    сам скрипт ждёт 45 секунд, чтобы сеть успела подняться). Логика:

    1. Ждёт 45 секунд, чтобы сеть после входа стабилизировалась.
    2. Быстрая проверка: если backend (localhost:5080) и туннель (адрес из
       переменной репозитория PUBLIC_API_URL) уже работают — ничего не делает.
    3. Иначе запускает start-public.ps1 с повторами: до 5 попыток с паузами
       45 секунд (сеть/VPN могли ещё подниматься).

    Весь вывод пишется в журнал: %TEMP%\uyutny-dvor-autostart.log.

.EXAMPLE
    .\scripts\autostart-public.ps1          # как это делает планировщик
    .\scripts\autostart-public.ps1 -Force   # пропустить быструю проверку и
                                            # полностью пересоздать туннель
#>
param(
    # Пропустить быструю проверку и всегда выполнять полный запуск
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$repoRoot     = Split-Path -Parent $PSScriptRoot
$publicScript = Join-Path $repoRoot 'scripts\start-public.ps1'
$repo         = 'dig-png/restaurant-booking'
$apiUrl       = 'http://localhost:5080'
$logFile      = Join-Path $env:TEMP 'uyutny-dvor-autostart.log'

function Write-Log {
    param([string]$Message)
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    Write-Host $line
    Add-Content -Path $logFile -Value $line -Encoding UTF8
}

function Test-Url {
    param([string]$Url)
    try { return (Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 10).StatusCode -eq 200 }
    catch { return $false }
}

Write-Log 'Автозапуск сработал (вход в систему).'

# Даём сети время подняться после входа
Start-Sleep -Seconds 45

# Быстрая проверка: всё уже работает — перезапускать ничего не нужно
if (-not $Force) {
    $backendOk = Test-Url "$apiUrl/api/health"
    $tunnelUrl = $null
    try { $tunnelUrl = (gh variable get PUBLIC_API_URL --repo $repo | Out-String).Trim() }
    catch { $tunnelUrl = $null }

    if ($backendOk -and $tunnelUrl -and (Test-Url "$tunnelUrl/api/health")) {
        Write-Log "Backend и туннель уже работают ($tunnelUrl) — ничего не делаю."
        exit 0
    }
    Write-Log "Backend=$backendOk, туннель=$tunnelUrl — запускаю полный сценарий."
}

# Полный запуск с повторами (сеть может быть недоступна первые минуты после входа)
$maxAttempts = 5
for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
    Write-Log "Попытка $attempt/${maxAttempts}: запускаю start-public.ps1…"
    try {
        & $publicScript *>> $logFile
        Write-Log 'Успешно завершено.'
        exit 0
    }
    catch {
        Write-Log "Ошибка: $($_.Exception.Message)"
        if ($attempt -lt $maxAttempts) { Start-Sleep -Seconds 45 }
    }
}

Write-Log "Все $maxAttempts попыток неудачны — сайт не открыт. Подробности в журнале: $logFile"
exit 1
