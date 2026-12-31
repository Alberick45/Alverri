# Shows one Windows notification. It stays until you press a button.
$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null

$title = [Security.SecurityElement]::Escape($env:ALV_TITLE)
$body = [Security.SecurityElement]::Escape($env:ALV_BODY)
$link = [Security.SecurityElement]::Escape($env:ALV_LINK)

$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml(@"
<toast scenario="reminder" activationType="protocol" launch="$link">
  <visual><binding template="ToastGeneric"><text>$title</text><text>$body</text></binding></visual>
  <actions>
    <action content="Start learning" activationType="protocol" arguments="$link"/>
    <action content="Snooze" activationType="system" arguments="snooze"/>
    <action content="Not now" activationType="system" arguments="dismiss"/>
  </actions>
</toast>
"@)
$toast = New-Object Windows.UI.Notifications.ToastNotification $xml
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:ALV_APP_ID).Show($toast)
