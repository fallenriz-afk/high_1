$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'data/catalog.json'
$target = Join-Path $root 'data/catalog.js'
$json = [IO.File]::ReadAllText($source)
$null = ConvertFrom-Json $json
$script = '/* Generated from catalog.json by scripts/build.ps1. */' + [Environment]::NewLine
$script += 'globalThis.CREDIT_DATA = ' + $json.Trim() + ';' + [Environment]::NewLine
[IO.File]::WriteAllText($target, $script, [Text.UTF8Encoding]::new($false))
Write-Output "Data updated: $target"
