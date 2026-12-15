# 把工程文件推到 GitHub（无 git 环境，走 GitHub REST API）
# 空仓库要先建第一个文件（Git Data API 在空仓库上会 409），之后再用 tree/commit 一次性提交。
# 用法：$env:GH_TOKEN="..." ; powershell -ExecutionPolicy Bypass -File tools/push-github.ps1

param(
  [string]$Owner = "Rrr7900",
  [string]$Repo = "xianda-campus-web",
  [string]$Branch = "main",
  [string]$Message = "鲜达校园 · 网页版（27 页 + 云函数源码 + 浏览器内后端，GitHub Pages 可直接跑）"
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

# ---- 0. 空仓库：先用 Contents API 建一个 .nojekyll 作为第一个提交 ----
$refExists = $true
try { Invoke-GitHub -Method GET -Uri "$api/git/ref/heads/$Branch" | Out-Null }
catch { $refExists = $false }

if (-not $refExists) {
  Write-Host "空仓库，先建第一个文件…"
  $empty = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(""))
  Invoke-GitHub -Method PUT -Uri "$api/contents/.nojekyll" -Body @{ message = "init"; content = $empty } | Out-Null
}

$ref = Invoke-GitHub -Method GET -Uri "$api/git/ref/heads/$Branch"
$baseCommit = $ref.object.sha
$baseTree = (Invoke-GitHub -Method GET -Uri "$api/git/commits/$baseCommit").tree.sha
Write-Host "基准提交: $baseCommit"

# ---- 1. 收集文件 ----
$excludeDirs = @("shots", "node_modules", ".git", "cloudbase-static", "dist", ".github")
$files = Get-ChildItem -Path $root -Recurse -File -Force | Where-Object {
  $rel = $_.FullName.Substring($root.Length + 1).Replace("\", "/")
  $parts = $rel.Split("/")
  if ($parts[0] -in $excludeDirs) { return $false }
  if ($rel -like "server/data/*") { return $false }
  if ($rel -like "*.zip") { return $false }
  if ($rel -like "tools/*.py") { return $false }
  if ($rel -like "tools/w[0-9]*") { return $false }
  if ($rel -eq ".nojekyll") { return $false }
  return $true
}
Write-Host "待推送 $($files.Count) 个文件"

# ---- 2. 创建 blob + tree ----
$tree = @()
$i = 0
foreach ($f in $files) {
  $rel = $f.FullName.Substring($root.Length + 1).Replace("\", "/")
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName))
  $blob = Invoke-GitHub -Method POST -Uri "$api/git/blobs" -Body @{ content = $b64; encoding = "base64" }
  $tree += @{ path = $rel; mode = "100644"; type = "blob"; sha = $blob.sha }
  $i++
  if ($i % 25 -eq 0) { Write-Host "  blob $i / $($files.Count)" }
}

$treeRes = Invoke-GitHub -Method POST -Uri "$api/git/trees" -Body @{ base_tree = $baseTree; tree = $tree }
Write-Host "tree: $($treeRes.sha)"

$commitRes = Invoke-GitHub -Method POST -Uri "$api/git/commits" -Body @{ message = $Message; tree = $treeRes.sha; parents = @($baseCommit) }
Write-Host "commit: $($commitRes.sha)"

Invoke-GitHub -Method PATCH -Uri "$api/git/refs/heads/$Branch" -Body @{ sha = $commitRes.sha; force = $true } | Out-Null
Write-Host "已更新分支 $Branch"
Write-Host "完成：https://github.com/$Owner/$Repo"
