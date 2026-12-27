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
  ".md"   = "text/markdown; charset=utf-8"
}

try {
  while ($Listener.IsListening) {
    $ar = $Listener.BeginGetContext($null, $null)
    try {
      while (-not $ar.AsyncWaitHandle.WaitOne(200)) {
        if (-not $Listener.IsListening) { break }
      }
      if (-not $Listener.IsListening) { break }
      $Context = $Listener.EndGetContext($ar)
    } catch [System.Net.HttpListenerException], [System.ObjectDisposedException] {
      break
    } finally {
      if ($ar -and $ar.AsyncWaitHandle) { $ar.AsyncWaitHandle.Close() }
    }

    try {
      $Method = $Context.Request.HttpMethod
      if ($Method -ne 'GET' -and $Method -ne 'HEAD') {
        $Context.Response.StatusCode = 405
        $Context.Response.Headers["Allow"] = "GET, HEAD"
        $Context.Response.Close()
        continue
      }

      try {
        $ReqPath = [System.Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath).TrimStart('/')
        if ([string]::IsNullOrEmpty($ReqPath)) { $ReqPath = "index.html" }
        $SafePath = $ReqPath -replace '/', '\'
        $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $SafePath))
      } catch {
        $Context.Response.StatusCode = 400
        $Context.Response.Close()
        continue
      }

      $RelPath = if ($FullPath.StartsWith($RootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        $FullPath.Substring($RootPrefix.Length)
      } else {
        $null
      }
      $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
      $IsHidden = $null -ne $RelPath -and ($RelPath -match '(^|\\)\.')

      if ($null -eq $RelPath -or $IsHidden -or $Ext -eq '.ps1' -or -not [System.IO.File]::Exists($FullPath)) {
        $Context.Response.StatusCode = 404
        $Context.Response.Close()
        continue
      }

      $Context.Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
      if ($Method -eq 'HEAD') {
        $Context.Response.ContentLength64 = ([System.IO.FileInfo]::new($FullPath)).Length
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
  try { $Listener.Stop() } catch { }
  $Listener.Close()
}
