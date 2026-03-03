$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:8080/")
$listener.Start()
Write-Host "Server running on http://localhost:8080/"

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    $localPath = $request.Url.LocalPath
    if ($localPath -eq "/") { $localPath = "/index.html" }

    $basePath = "c:\Users\shobo\.gemini\antigravity\playground\shimmering-perigee\renpai-checker"
    $filePath = Join-Path $basePath ($localPath.TrimStart("/"))

    if (Test-Path $filePath) {
        $content = [System.IO.File]::ReadAllBytes($filePath)
        $ext = [System.IO.Path]::GetExtension($filePath)
        $contentType = "application/octet-stream"
        if ($ext -eq ".html") { $contentType = "text/html; charset=utf-8" }
        if ($ext -eq ".css") { $contentType = "text/css; charset=utf-8" }
        if ($ext -eq ".js") { $contentType = "application/javascript; charset=utf-8" }
        $response.ContentType = $contentType
        $response.ContentLength64 = $content.Length
        $response.OutputStream.Write($content, 0, $content.Length)
    } else {
        $response.StatusCode = 404
    }
    $response.Close()
}
