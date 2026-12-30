# Removes one reminder task, if it is there.
$ErrorActionPreference = 'Stop'
$task = Get-ScheduledTask -TaskPath $env:ALV_FOLDER -TaskName $env:ALV_NAME -ErrorAction SilentlyContinue
if ($task) { $task | Unregister-ScheduledTask -Confirm:$false }
exit 0
