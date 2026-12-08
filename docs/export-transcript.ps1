param(
    [string] $ThreadId = $env:CODEX_THREAD_ID,
    [string] $SessionFile
)
$ErrorActionPreference = 'Stop'
if (-not $SessionFile) {
    if (-not $ThreadId) {
        throw 'Pass -ThreadId or -SessionFile.'
    }
    $sessionRoots = @('sessions', 'archived_sessions') | ForEach-Object {
        Join-Path (Join-Path $env:USERPROFILE '.codex') $_
    } | Where-Object { Test-Path -LiteralPath $_ }
    $sessions = Get-ChildItem -LiteralPath $sessionRoots -Recurse -File -Filter "*$ThreadId.jsonl"
    if (@($sessions).Count -ne 1) {
        throw 'Could not identify one matching session. Pass its exact path with -SessionFile.'
    }
    $SessionFile = $sessions.FullName
}

$markdown = [System.Collections.Generic.List[string]]::new()
$markdown.Add("# Eneba Internship Assignment 2027 - AI conversation")
$markdown.Add('')
$messages = 0
foreach ($line in Get-Content -LiteralPath $SessionFile -Encoding UTF8) {
    try { $event = ConvertFrom-Json $line } catch {
        # A live session may still be writing its final line.
        if ($line -notmatch '\}\s*$') { continue }
        throw
    }
    $message = $event.payload
    if ($event.type -ne 'response_item') { continue }
    $label = 'Assistant'
    if ($message.type -eq 'message' -and $message.role -in @('user', 'assistant')) {
        $text = ($message.content | Where-Object { $_.type -in @('input_text', 'output_text') } | ForEach-Object { $_.text }) -join "`n"
        if ($message.role -eq 'user') { $label = 'User' }
    } elseif ($message.type -eq 'function_call' -and $message.name -eq 'send_message_to_user_async') {
        $text = (ConvertFrom-Json $message.arguments).message
    } elseif ($message.type -eq 'function_call' -and $message.name -eq 'request_user_input_async') {
        $questions = (ConvertFrom-Json $message.arguments).questions
        $text = ($questions | ForEach-Object {
            $question = $_.title
            if ($_.options) { $question += "`n`n- " + ($_.options -join "`n- ") }
            $question
        }) -join "`n`n"
    } else { continue }
    if (-not $text -or $text.TrimStart().StartsWith('<environment_context>')) { continue }
    $markdown.Add("## $label")
    $markdown.Add('')
    $markdown.Add($text)
    $markdown.Add('')
    $messages++
}
if ($messages -eq 0) { throw 'No conversation messages were found in this session.' }
$outputPath = Join-Path $PSScriptRoot 'AI-Conversation.md'
[System.IO.File]::WriteAllLines($outputPath, $markdown, [System.Text.UTF8Encoding]::new($false))
Write-Output "Exported $messages original messages to $outputPath"
