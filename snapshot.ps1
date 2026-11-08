param([string]$OutFile = "snapshot.txt")
$root      = (Get-Location).Path
$outPath   = [System.IO.Path]::GetFullPath((Join-Path $root $OutFile))
$skipDirs  = @('node_modules','dist','build','.git','.vite','coverage','uploads','private-uploads','.kiro','.vscode','.idea')
$skipFiles = @('package-lock.json','pnpm-lock.yaml','yarn.lock')
$textExt   = @('.ts','.tsx','.js','.jsx','.cjs','.mjs','.json','.sql','.css','.html','.md','.yml','.yaml','.txt')
$maxBytes  = 300KB
$secretKey = 'PASSWORD|SECRET|TOKEN|PRIVATE|API_KEY|DATABASE_URL'
function Mask-Env([string]$text) {
    ($text -split "`r?`n" | ForEach-Object {
        if ($_ -match '^\s*([A-Za-z0-9_]+)\s*=') {
            $k = $Matches[1]
            if ($k -match $secretKey) { "$k=***" } else { $_ }
        } else { $_ }
    }) -join "`n"
}
$files = Get-ChildItem -Path $root -Recurse -File -Force | Where-Object {
    $rel   = $_.FullName.Substring($root.Length).TrimStart('\')
    $parts = $rel.Split('\')
    $dirs  = if ($parts.Length -gt 1) { $parts[0..($parts.Length - 2)] } else { @() }
    $isEnv = $_.Name -like '.env*'
    ($_.FullName -ne $outPath) -and
    -not ($dirs | Where-Object { $skipDirs -contains $_ }) -and
    -not ($skipFiles -contains $_.Name) -and
    ($_.Name -notlike '*snapshot*') -and
    ($_.Length -le $maxBytes) -and
    ($isEnv -or ($textExt -contains $_.Extension.ToLower()))
} | Sort-Object FullName
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("## FILE LIST ($($files.Count) files)")
foreach ($f in $files) { [void]$sb.AppendLine($f.FullName.Substring($root.Length).TrimStart('\')) }
foreach ($f in $files) {
    $rel     = $f.FullName.Substring($root.Length).TrimStart('\')
    $content = [System.IO.File]::ReadAllText($f.FullName)
    if ($f.Name -like '.env*') { $content = Mask-Env $content }
    [void]$sb.Append("`n===== FILE: $rel =====`n")
    [void]$sb.Append($content.TrimEnd())
    [void]$sb.Append("`n")
}
[System.IO.File]::WriteAllText($outPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Done: $($files.Count) files -> $outPath ($([math]::Round((Get-Item $outPath).Length / 1KB)) KB)"
