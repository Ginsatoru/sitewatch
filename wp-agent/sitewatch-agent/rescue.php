<?php
// SiteWatch rescue endpoint. Runs without loading WordPress, so it still works when an update
// has broken the site or it is stuck in maintenance mode. Every request must be signed.
require __DIR__ . '/lib.php';

$action = isset($_GET['action']) ? (string) $_GET['action'] : '';
$body = (string) file_get_contents('php://input');
$auth = swa_auth($_SERVER['REQUEST_METHOD'] ?? 'GET', "rescue:$action", $body);
if ($auth !== true) swa_json(['error' => $auth], 401);
$in = json_decode($body, true) ?: [];
@set_time_limit(0);
ignore_user_abort(true);

switch ($action) {
  case 'status':
    swa_json(['maintenance' => swa_maintenance(swa_wp_root()), 'locks' => swa_locks_active(), 'backups' => swa_manifests()]);
  case 'resolve':
    swa_json(swa_resolve((string) ($in['job'] ?? '')));
  case 'progress':
    swa_json(['pct' => swa_progress_get((string) ($in['job'] ?? ''))]);
  case 'clear-maintenance':
    swa_json(swa_clear_maintenance(swa_wp_root(), (int) ($in['timeout'] ?? 10)));
  case 'logs':
    swa_json(swa_logs((int) ($in['age'] ?? 600), (int) ($in['end'] ?? 0)));
}
swa_json(['error' => 'Unknown action'], 404);