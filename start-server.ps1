param(
  [int]$Port = 8080
)

$Root = [System.IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
$RootPrefix = "$Root\"
$Prefix = "http://localhost:$Port/"

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "Real Engine Simulator laeuft auf $Prefix" -ForegroundColor Green

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".wasm" = "application/wasm"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".webp" = "image/webp"
  ".ico"  = "image/x-icon"
  ".glb"  = "model/gltf-binary"
}

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    try {
      $ReqPath = [System.Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath).TrimStart('/')
      if ([string]::IsNullOrEmpty($ReqPath)) { $ReqPath = "index.html" }

      $SafePath = $ReqPath -replace '/', '\'
      $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $SafePath))

      if (-not $FullPath.StartsWith($RootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $FullPath -PathType Leaf)) {
        $Context.Response.StatusCode = 404
        $Context.Response.Close()
        continue
      }

      $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
      $Context.Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
      if ($Context.Request.HttpMethod -eq 'HEAD') {
        $Context.Response.ContentLength64 = (Get-Item $FullPath).Length
        $Context.Response.Close()
        continue
      }
      $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
      $Context.Response.ContentLength64 = $Bytes.Length
      $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
      $Context.Response.OutputStream.Close()
    } catch {
      try { $Context.Response.Abort() } catch { }
    }
  }
} finally {
  $Listener.Stop()
}
