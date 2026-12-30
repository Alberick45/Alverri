# Creates or replaces one reminder task for the current user. Values come from ALV_ variables.
$ErrorActionPreference = 'Stop'
$names = @{ mon = 'Monday'; tue = 'Tuesday'; wed = 'Wednesday'; thu = 'Thursday'; fri = 'Friday'; sat = 'Saturday'; sun = 'Sunday' }
$days = $env:ALV_DAYS.Split(',') | ForEach-Object { $names[$_] }

$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $env:ALV_TIME
$action = New-ScheduledTaskAction -Execute $env:ALV_PYTHON -Argument "`"$env:ALV_SCRIPT`" $env:ALV_ARGUMENT" -WorkingDirectory $env:ALV_ROOT
# StartWhenAvailable: if the computer was off at that time, remind when it is next on
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)

Register-ScheduledTask -TaskPath $env:ALV_FOLDER -TaskName $env:ALV_NAME -Trigger $trigger -Action $action -Settings $settings -Description 'Alverri study reminder' -Force | Out-Null
