[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $projectRoot "manifest.json"
$outputDirectory = Join-Path $projectRoot "dist"

$releaseFiles = @(
    "LICENSE"
    "icons/icon-16.png"
    "icons/icon-32.png"
    "icons/icon-48.png"
    "icons/icon-128.png"
    "manifest.json"
    "popup-editor.js"
    "popup-model.js"
    "popup-view.js"
    "popup.css"
    "popup.html"
    "popup.js"
    "rules.js"
    "storage.js"
    "theme.js"
    "transaction.js"
    "validation.js"
) | Sort-Object

if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
    throw "Manifest not found: $manifestPath"
}

$manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
if ($manifest.manifest_version -ne 3) {
    throw "Only Manifest V3 releases are supported."
}

$version = [string]$manifest.version
if ($version -notmatch '^(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*)){0,3}$') {
    throw "Invalid Chromium extension version: $version"
}

foreach ($relativePath in $releaseFiles) {
    $sourcePath = Join-Path $projectRoot ($relativePath -replace '/', [IO.Path]::DirectorySeparatorChar)
    if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf)) {
        throw "Required release file not found: $relativePath"
    }
}

[IO.Directory]::CreateDirectory($outputDirectory) | Out-Null

$archiveName = "SiteHeaders-$version.zip"
$archivePath = Join-Path $outputDirectory $archiveName
$checksumPath = "$archivePath.sha256"
$fixedTimestamp = [DateTimeOffset]::new(1980, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
$strictUtf8 = [Text.UTF8Encoding]::new($false, $true)
$outputUtf8 = [Text.UTF8Encoding]::new($false)

# A failed archive rewrite must not leave a checksum that appears to validate it.
[IO.File]::WriteAllText($checksumPath, "", $outputUtf8)

$archiveStream = [IO.File]::Open(
    $archivePath,
    [IO.FileMode]::Create,
    [IO.FileAccess]::ReadWrite,
    [IO.FileShare]::None
)

try {
    $archive = [IO.Compression.ZipArchive]::new(
        $archiveStream,
        [IO.Compression.ZipArchiveMode]::Create,
        $true
    )

    try {
        foreach ($relativePath in $releaseFiles) {
            $sourcePath = Join-Path $projectRoot ($relativePath -replace '/', [IO.Path]::DirectorySeparatorChar)
            $entry = $archive.CreateEntry($relativePath, [IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = $fixedTimestamp
            $entryStream = $entry.Open()

            try {
                if ([IO.Path]::GetExtension($relativePath) -eq ".png") {
                    $bytes = [IO.File]::ReadAllBytes($sourcePath)
                }
                else {
                    $text = [IO.File]::ReadAllText($sourcePath, $strictUtf8)
                    $text = $text.Replace("`r`n", "`n").Replace("`r", "`n")
                    $bytes = $outputUtf8.GetBytes($text)
                }

                $entryStream.Write($bytes, 0, $bytes.Length)
            }
            finally {
                $entryStream.Dispose()
            }
        }
    }
    finally {
        $archive.Dispose()
    }
}
finally {
    $archiveStream.Dispose()
}

$verificationStream = [IO.File]::OpenRead($archivePath)
try {
    $verificationArchive = [IO.Compression.ZipArchive]::new(
        $verificationStream,
        [IO.Compression.ZipArchiveMode]::Read
    )

    try {
        $actualEntries = @($verificationArchive.Entries.FullName | Sort-Object)
        if ([string]::Join("`n", $actualEntries) -ne [string]::Join("`n", $releaseFiles)) {
            throw "Generated archive contents do not match the release allowlist."
        }

        if (-not $verificationArchive.GetEntry("manifest.json")) {
            throw "Generated archive does not contain manifest.json at its root."
        }
    }
    finally {
        $verificationArchive.Dispose()
    }
}
finally {
    $verificationStream.Dispose()
}

$hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText($checksumPath, "$hash  $archiveName`n", $outputUtf8)

Write-Output "Created $archivePath"
Write-Output "SHA256 $hash"
