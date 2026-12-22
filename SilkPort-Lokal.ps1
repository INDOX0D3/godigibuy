param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function Get-SilkPortServer {
    foreach ($listener in (Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 3000,3001 })) {
        $process = Get-Process -Id $listener.OwningProcess
        $info = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)"
        if ($process.ProcessName -ne 'node' -or $info.CommandLine -notmatch '\s(server|local-admin)\.mjs\s*$') {
            if ($listener.LocalPort -eq 3001) { throw 'Port 3001 dipakai aplikasi lain.' }
            continue
        }
        $url = "http://127.0.0.1:$($listener.LocalPort)"
        $page = Invoke-WebRequest -UseBasicParsing "$url/" -TimeoutSec 4 -MaximumRedirection 0
        $api = Invoke-RestMethod "$url/api" -TimeoutSec 4 -MaximumRedirection 0
        if ($page.Content -notmatch '<title>SilkPort Market</title>' -or $null -eq $api.version -or ($api.simulation -eq $false -and !$api.liveQris)) {
            throw "Tidak dapat memastikan identitas SilkPort lokal di $url."
        }
        Write-Host "SilkPort lokal $url (PID $($process.Id))"
        $process
    }
}
if ($env:NODE_ENV -in 'production','preview') { throw 'Khusus server lokal.' }
node.exe --check server.mjs
if ($LASTEXITCODE) { exit 1 }
$servers = @(Get-SilkPortServer | Sort-Object Id -Unique)
if ($CheckOnly) { return }
if ($servers.Count) {
    if ((Read-Host 'Hentikan server SilkPort di atas dan jalankan versi terbaru? Ketik Y') -ne 'Y') { exit 0 }
    foreach ($server in $servers) {
        if (!$server.HasExited) {
            Stop-Process -InputObject $server
            if (!$server.WaitForExit(5000)) { throw 'Server lama masih berjalan.' }
        }
    }
}
$env:HOST = '127.0.0.1'
$env:PORT = '3001'
Write-Host 'Biarkan jendela ini terbuka. Tekan Ctrl+C untuk berhenti.'
node.exe --env-file=.env local-admin.mjs
exit $LASTEXITCODE
