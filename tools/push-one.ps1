# 向已有仓库追加/更新一组文件（Git Data API，单次提交）
# 用法：$env:GH_TOKEN="..." ; powershell -ExecutionPolicy Bypass -File tools\push-one.ps1 <相对路径> [<相对路径>...]

param(
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Paths,
  [string]$Owner = "Rrr7900",
  [string]$Repo = "xianda-campus-web",
  [string]$Branch = "main",
  [string]$Message = "Add GitHub Pages workflow"
)

$ErrorActionPreference = "Stop"
$token = $env:GH_TOKEN
if (-not $token) { throw "缺少 GH_TOKEN" }
$root = Split-Path -Parent $PSScriptRoot
$headers = @{ Authorization = "Bearer $token"; "User-Agent" = "dsh-deploy"; Accept = "application/vnd.github+json" }
$api = "https://api.github.com/repos/$Owner/$Repo"

function Invoke-GitHub {
  param([string]$Method, [string]$Uri, $Body, [int]$TimeoutSec = 60)
  $a = @{ Method = $Method; Uri = $Uri; Headers = $headers; TimeoutSec = $TimeoutSec; UseBasicParsing = $true }
  if ($null -ne $Body) {
    $json = $Body | ConvertTo-Json -Depth 6 -Compress
    $a["ContentType"] = "application/json; charset=utf-8"
    $a["Body"] = [Text.Encoding]::UTF8.GetBytes($json)
  }
  return Invoke-RestMethod @a
}

$ref = Invoke-GitHub -Method GET -Uri "$api/git/ref/heads/$Branch"
$baseCommit = $ref.object.sha
$baseTree = (Invoke-GitHub -Method GET -Uri "$api/git/commits/$baseCommit").tree.sha

$tree = @()
foreach ($p in $Paths) {
  $full = Join-Path $root ($p -replace "/", "\")
  if (-not (Test-Path $full)) { throw "文件不存在: $p" }
  $rel = (Resolve-Path $full).Path.Substring($root.Length + 1).Replace("\", "/")
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($full))
  $blob = Invoke-GitHub -Method POST -Uri "$api/git/blobs" -Body @{ content = $b64; encoding = "base64" }
  $tree += @{ path = $rel; mode = "100644"; type = "blob"; sha = $blob.sha }
  Write-Host "  blob: $rel"
}

$treeRes = Invoke-GitHub -Method POST -Uri "$api/git/trees" -Body @{ base_tree = $baseTree; tree = $tree }
$commitRes = Invoke-GitHub -Method POST -Uri "$api/git/commits" -Body @{ message = $Message; tree = $treeRes.sha; parents = @($baseCommit) }
Invoke-GitHub -Method PATCH -Uri "$api/git/refs/heads/$Branch" -Body @{ sha = $commitRes.sha; force = $true } | Out-Null
Write-Host "已提交: $($commitRes.sha)"
