param([switch]$SkipWebBuild)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $projectRoot

# Consultar también el perfil persistente: VS Code puede heredar un entorno antiguo.
$javaCandidates = @([Environment]::GetEnvironmentVariable('JAVA_HOME', 'User'), $env:JAVA_HOME)
$javaHome = $javaCandidates | Where-Object {
    $_ -and (Test-Path -LiteralPath (Join-Path $_ 'release')) -and
    (Get-Content -LiteralPath (Join-Path $_ 'release') -Raw) -match 'JAVA_VERSION="21\.'
} | Select-Object -First 1
if (-not $javaHome) { throw 'Se requiere JDK 21. Configura JAVA_HOME antes de compilar Android.' }
$sdkHome = [Environment]::GetEnvironmentVariable('ANDROID_HOME', 'User')
if (-not $sdkHome) { $sdkHome = $env:ANDROID_HOME }
if (-not $sdkHome -or -not (Test-Path -LiteralPath (Join-Path $sdkHome 'platforms/android-36/android.jar'))) {
    throw 'Configura ANDROID_HOME e instala Android SDK Platform 36.'
}
$env:JAVA_HOME = $javaHome
$env:ANDROID_HOME = $sdkHome
$env:Path = (Join-Path $javaHome 'bin') + ';' + $env:Path

function Invoke-Checked {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Falló $Executable (código $LASTEXITCODE)." }
}

Invoke-Checked (Join-Path $javaHome 'bin/java.exe') @('-version')
if (-not $SkipWebBuild) { Invoke-Checked 'npm.cmd' @('run', 'build') }
if (-not (Test-Path -LiteralPath 'www/index.html')) { throw 'No hay compilación web en www.' }
Invoke-Checked 'npx.cmd' @('cap', 'sync', 'android')
Push-Location android
try { Invoke-Checked '.\gradlew.bat' @('assembleDebug', '--console=plain') }
finally { Pop-Location }

$apk = Join-Path $projectRoot 'android/app/build/outputs/apk/debug/app-debug.apk'
if (-not (Test-Path -LiteralPath $apk)) { throw 'Gradle no generó app-debug.apk.' }

# Comparación byte a byte por SHA-256 de todos los archivos web empaquetados.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($apk)
$webRoot = Join-Path $projectRoot 'www'
$checked = 0
try {
    foreach ($file in Get-ChildItem -LiteralPath $webRoot -File -Recurse) {
        $relative = $file.FullName.Substring($webRoot.Length + 1).Replace('\', '/')
        $entry = $archive.GetEntry('assets/public/' + $relative)
        if (-not $entry) { throw "Falta en la APK: $relative" }
        $stream = $entry.Open()
        $hasher = [Security.Cryptography.SHA256]::Create()
        try { $packedHash = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
        finally { $stream.Dispose(); $hasher.Dispose() }
        if ($packedHash -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
            throw "La APK contiene una versión diferente de $relative."
        }
        $checked++
    }
} finally { $archive.Dispose() }

$delivery = Join-Path $projectRoot 'entrega/APK'
New-Item -ItemType Directory -Path $delivery -Force | Out-Null
$copy = Join-Path $delivery 'APK 6.apk'
$buildId = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss') + 'Z'
if (Test-Path -LiteralPath $copy) {
    $archiveRoot = $env:VANDICASH_BACKUP_DIR
    if (-not $archiveRoot) { $archiveRoot = Join-Path (Split-Path $projectRoot -Parent) 'Respaldos/VandiCash-AP3/compilaciones' }
    $archiveRoot = [IO.Path]::GetFullPath($archiveRoot)
    if ($archiveRoot.Equals($projectRoot, [StringComparison]::OrdinalIgnoreCase) -or
        $archiveRoot.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'El respaldo de APK anteriores debe estar fuera del proyecto.'
    }
    New-Item -ItemType Directory -Path $archiveRoot -Force | Out-Null
    $oldCopy = Join-Path $archiveRoot ("APK 6-$buildId.apk")
    Copy-Item -LiteralPath $copy -Destination $oldCopy
    if ((Get-FileHash -LiteralPath $copy).Hash -ne (Get-FileHash -LiteralPath $oldCopy).Hash) {
        throw 'No se pudo verificar el respaldo de la APK 6 anterior.'
    }
}
$unit5 = Join-Path $delivery 'APK 5.apk'
$expectedUnit5 = '7ED23997A03EA4238B683167FC0BD9593325B4E8906DA2E2A4964284E3827BE0'
if ((Test-Path -LiteralPath $unit5) -and (Get-FileHash -LiteralPath $unit5).Hash -ne $expectedUnit5) {
    throw 'APK 5 no coincide con el original protegido. No se ha reemplazado ninguna APK.'
}
$signer = Get-ChildItem -LiteralPath (Join-Path $sdkHome 'build-tools') -Directory |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'apksigner.bat' } |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $signer) { throw 'No se encuentra apksigner en Android SDK Build-Tools.' }
Invoke-Checked $signer @('verify', '--verbose', $apk)
Copy-Item -LiteralPath $apk -Destination $copy
$hash = (Get-FileHash -LiteralPath $copy -Algorithm SHA256).Hash
$manifest = [ordered]@{
    generated_utc = [DateTime]::UtcNow.ToString('o')
    apk5 = @{ file = 'APK 5.apk'; sha256 = $expectedUnit5; present = (Test-Path -LiteralPath $unit5); protected_original = $true }
    apk6 = @{ file = 'APK 6.apk'; sha256 = $hash; bytes = (Get-Item -LiteralPath $copy).Length; verified_web_files = $checked; signature_verified = $true }
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $projectRoot 'entrega/manifest.json') -Encoding UTF8
Write-Output "APK verificada: $checked archivos web coinciden con www."
Write-Output "APK de entrega: $copy"
Write-Output "SHA256: $hash"
