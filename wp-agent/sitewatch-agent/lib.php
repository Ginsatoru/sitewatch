<?php
// SiteWatch Agent core. Plain PHP with no WordPress dependency, so rescue.php can use it
// even when WordPress itself is broken. Compatible with PHP 7.2+.
if (!defined('SWA_LIB')) {
  define('SWA_LIB', 1);
  define('SWA_LOCK_TTL', 900); // a lock with no heartbeat for 15 minutes belongs to a dead process
  define('SWA_SKEW', 300);     // allowed clock difference for signed requests (seconds)
}

function swa_json($data, $code = 200) {
  http_response_code($code);
  header('Content-Type: application/json');
  header('Cache-Control: no-store');
  echo json_encode($data);
  exit;
}

// wp-content (parent of the plugins folder). Agent data lives in wp-content/sitewatch/
function swa_content_dir() { return dirname(__DIR__, 2); }

function swa_data($sub = '') {
  $base = swa_content_dir() . '/sitewatch';
  if (!is_dir($base)) {
    @mkdir($base, 0755, true);
    @file_put_contents("$base/.htaccess", "Require all denied\nDeny from all\n");
    @file_put_contents("$base/index.php", "<?php\n");
  }
  $dir = $sub ? "$base/$sub" : $base;
  if (!is_dir($dir)) @mkdir($dir, 0755, true);
  return $dir;
}

function swa_wp_root() {
  foreach ([dirname(swa_content_dir()), dirname(swa_content_dir(), 2)] as $dir) {
    if (is_file("$dir/wp-load.php")) return $dir;
  }
  return dirname(swa_content_dir());
}

// ---- Config (key + home URL). A PHP file so it is never readable over the web.
function swa_config() {
  $file = swa_data() . '/config.php';
  $cfg = is_file($file) ? include $file : [];
  return is_array($cfg) ? $cfg : [];
}

function swa_save_config($cfg) {
  $file = swa_data() . '/config.php';
  $tmp = "$file." . bin2hex(random_bytes(4));
  file_put_contents($tmp, "<?php\nreturn " . var_export($cfg, true) . ";\n");
  rename($tmp, $file);
}

// ---- Request signing: HMAC-SHA256 over time, nonce, method, route and body hash
function swa_auth($method, $route, $body) {
  $key = swa_config()['key'] ?? '';
  $ts = $_SERVER['HTTP_X_SITEWATCH_TIME'] ?? '';
  $nonce = $_SERVER['HTTP_X_SITEWATCH_NONCE'] ?? '';
  $sig = $_SERVER['HTTP_X_SITEWATCH_SIGNATURE'] ?? '';
  if (strlen($key) < 32) return 'Agent key not configured';
  if (!ctype_digit($ts) || abs(time() - (int) $ts) > SWA_SKEW) return 'Request expired, check the computer clock';
  if (!preg_match('/^[a-f0-9]{16,64}$/', $nonce)) return 'Invalid request';
  $expected = hash_hmac('sha256', implode("\n", [$ts, $nonce, strtoupper($method), $route, hash('sha256', $body)]), $key);
  if (!hash_equals($expected, $sig)) return 'Invalid signature, check the agent key';

  // Replay protection: each nonce is accepted once inside the time window
  $dir = swa_data('nonces');
  if (!@fopen("$dir/$nonce", 'x')) return 'Request already used';
  if (mt_rand(1, 50) === 1) {
    foreach (glob("$dir/*") ?: [] as $f) if (filemtime($f) < time() - 2 * SWA_SKEW) @unlink($f);
  }
  return true;
}

// ---- Safe file operations
function swa_valid_name($name) {
  return is_string($name) && strlen($name) <= 200 && preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*$/', $name) && strpos($name, '..') === false;
}

function swa_job_id($id) { return is_string($id) && preg_match('/^[A-Za-z0-9-]{6,64}$/', $id); }

function swa_inside($path, $root) {
  $p = realpath($path);
  $r = realpath($root);
  return $p && $r && strpos($p, rtrim($r, '/\\') . DIRECTORY_SEPARATOR) === 0;
}

function swa_stats($path) {
  if (is_file($path)) return ['files' => 1, 'bytes' => filesize($path)];
  $files = 0; $bytes = 0;
  if (!is_dir($path)) return ['files' => 0, 'bytes' => 0];
  $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS));
  foreach ($it as $f) if ($f->isFile()) { $files++; $bytes += $f->getSize(); }
  return ['files' => $files, 'bytes' => $bytes];
}

function swa_copy($src, $dst) {
  if (file_exists($dst)) return false;
  if (is_file($src)) {
    if (!copy($src, $dst)) return false;
    // Make PHP drop any cached compiled copy so the restored code is used immediately
    if (substr($dst, -4) === '.php' && function_exists('opcache_invalidate')) @opcache_invalidate($dst, true);
    return true;
  }
  if (!@mkdir($dst, 0755)) return false;
  foreach (scandir($src) as $f) {
    if ($f === '.' || $f === '..') continue;
    if (!swa_copy("$src/$f", "$dst/$f")) return false;
  }
  return true;
}

// Deletes only paths inside $root (never $root itself)
function swa_delete($path, $root) {
  if (!file_exists($path) && !is_link($path)) return true;
  if (!swa_inside($path, $root)) return false;
  if (is_file($path) || is_link($path)) return @unlink($path);
  foreach (scandir($path) as $f) {
    if ($f !== '.' && $f !== '..' && !swa_delete("$path/$f", $root)) return false;
  }
  return @rmdir($path);
}

// ---- Locks (one update per plugin/theme at a time, with heartbeat)
function swa_lock_path($key) { return swa_data('locks') . "/$key.lock"; }

function swa_lock_acquire($key, $job) {
  $file = swa_lock_path($key);
  if (is_file($file) && filemtime($file) > time() - SWA_LOCK_TTL) return false;
  @unlink($file);
  $h = @fopen($file, 'x');
  if (!$h) return false;
  fwrite($h, json_encode(['job' => $job, 'time' => time()]));
  fclose($h);
  return true;
}

function swa_lock_touch($key) { @touch(swa_lock_path($key)); clearstatcache(); }

function swa_lock_job($key) {
  $file = swa_lock_path($key);
  if (!is_file($file)) return null;
  $data = json_decode((string) @file_get_contents($file), true);
  return ['job' => $data['job'] ?? '', 'alive' => filemtime($file) > time() - SWA_LOCK_TTL];
}

function swa_lock_release($key, $job) {
  $l = swa_lock_job($key);
  if ($l && $l['job'] === $job) @unlink(swa_lock_path($key));
}

function swa_locks_active() {
  $n = 0;
  foreach (glob(swa_data('locks') . '/*.lock') ?: [] as $f) if (filemtime($f) > time() - SWA_LOCK_TTL) $n++;
  return $n;
}

// ---- Versions and health
function swa_version($target, $type) {
  $file = $type === 'theme' ? "$target/style.css" : $target;
  if ($type === 'plugin' && is_dir($target)) {
    $file = null;
    foreach (glob("$target/*.php") ?: [] as $f) {
      if (preg_match('/^[ \t\/*#@]*Plugin Name:/mi', (string) file_get_contents($f, false, null, 0, 8192))) { $file = $f; break; }
    }
  }
  if (!$file || !is_file($file)) return null;
  return preg_match('/^[ \t\/*#@]*Version:(.*)$/mi', (string) file_get_contents($file, false, null, 0, 8192), $m) ? trim($m[1]) : null;
}

function swa_get($url) {
  if (function_exists('curl_init')) {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5,
      CURLOPT_TIMEOUT => 30, CURLOPT_SSL_VERIFYPEER => false, CURLOPT_SSL_VERIFYHOST => 0, CURLOPT_USERAGENT => 'SiteWatch-Agent']);
    $body = curl_exec($c);
    $code = (int) curl_getinfo($c, CURLINFO_HTTP_CODE);
    $err = curl_error($c);
    curl_close($c);
    return [$code, (string) $body, $err];
  }
  $ctx = stream_context_create(['http' => ['timeout' => 30, 'ignore_errors' => true, 'user_agent' => 'SiteWatch-Agent'],
    'ssl' => ['verify_peer' => false, 'verify_peer_name' => false]]);
  $body = @file_get_contents($url, false, $ctx);
  $code = isset($http_response_header[0]) && preg_match('/\s(\d{3})/', $http_response_header[0], $m) ? (int) $m[1] : 0;
  return [$code, (string) $body, $body === false ? 'Request failed' : ''];
}

// Healthy when the home page and the agent ping (which loads every active plugin) both work
function swa_health($home = null) {
  $home = rtrim($home ?: (swa_config()['home'] ?? ''), '/');
  if (!$home) return [false, 'Home URL unknown'];
  $bust = 'sw=' . time();
  list($code, $body, $err) = swa_get("$home/?$bust");
  if ($code === 0) return [false, "Home page unreachable: $err"];
  if ($code === 503 && stripos($body, 'maintenance') !== false) return [false, 'Site is in maintenance mode'];
  if ($code >= 500) return [false, "Home page returned HTTP $code"];
  foreach (['There has been a critical error', 'Fatal error', 'Parse error', 'Error establishing a database connection'] as $bad) {
    if (stripos($body, $bad) !== false) return [false, "Home page shows: $bad"];
  }
  list($code, $body) = swa_get("$home/?rest_route=/sitewatch/v1/ping&$bust");
  if ($code !== 200 || strpos($body, '"sitewatch":"ok"') === false) return [false, "WordPress did not load correctly (HTTP $code)"];
  return [true, 'Site responds normally'];
}

// ---- Backups: wp-content/sitewatch/backups/<job>/ holds manifest.json and data (the copy)
function swa_backup_dir($job) { return swa_data('backups') . "/$job"; }

function swa_manifest($job) {
  $f = swa_backup_dir($job) . '/manifest.json';
  return is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
}

function swa_manifest_save($m) {
  file_put_contents(swa_backup_dir($m['job']) . '/manifest.json', json_encode($m, JSON_PRETTY_PRINT));
}

function swa_manifests() {
  $out = [];
  foreach (glob(swa_data('backups') . '/*/manifest.json') ?: [] as $f) {
    $m = json_decode((string) file_get_contents($f), true);
    if ($m) $out[] = array_intersect_key($m, array_flip(['job', 'type', 'item', 'slug', 'from', 'state', 'created']));
  }
  return $out;
}

// Validated target for a plugin/theme folder or single-file plugin
function swa_check_target($target, $root, $slug) {
  if (!swa_valid_name($slug)) throw new Exception('Invalid folder name');
  if (realpath(dirname($target)) !== realpath($root)) throw new Exception('Target is outside the expected folder');
  if (basename($target) !== $slug) throw new Exception('Target does not match the item');
  if (strpos((string) realpath($root), (string) realpath(swa_content_dir())) !== 0) throw new Exception('Folder is outside wp-content');
}

function swa_backup($job, $type, $item, $slug, $target, $root, $extra = []) {
  swa_check_target($target, $root, $slug);
  if (!file_exists($target)) throw new Exception('Original files not found');
  $stats = swa_stats($target);
  $free = @disk_free_space(swa_content_dir());
  if ($free !== false && $free < $stats['bytes'] * 2 + 5 * 1048576) throw new Exception('Not enough disk space for a backup');
  if (!is_writable(swa_data('backups'))) throw new Exception('Backup folder is not writable');

  $dir = swa_backup_dir($job);
  if (!@mkdir($dir, 0755)) throw new Exception('A backup for this job already exists');
  $m = array_merge(['job' => $job, 'type' => $type, 'item' => $item, 'slug' => $slug, 'target' => $target, 'root' => $root,
    'files' => $stats['files'], 'bytes' => $stats['bytes'], 'state' => 'copying', 'created' => time()], $extra);
  swa_manifest_save($m);
  if (!swa_copy($target, "$dir/data") || swa_stats("$dir/data") !== $stats) {
    swa_delete($dir, swa_data('backups'));
    throw new Exception('Backup copy could not be verified');
  }
  $m['state'] = 'backed_up';
  swa_manifest_save($m);
  return $m;
}

function swa_drop_backup($m) { return swa_delete(swa_backup_dir($m['job']), swa_data('backups')); }

// Puts the backed-up files back. The broken files are moved into the backup folder first.
function swa_restore(&$m, &$steps) {
  swa_check_target($m['target'], $m['root'], $m['slug']);
  $dir = swa_backup_dir($m['job']);
  if (!file_exists("$dir/data")) { $steps[] = 'Backup files missing, cannot restore'; return false; }
  if (file_exists($m['target']) && !@rename($m['target'], "$dir/broken-" . time())) {
    $steps[] = 'Could not move the failed files aside';
    return false;
  }
  if (!swa_copy("$dir/data", $m['target']) || swa_stats($m['target']) !== ['files' => $m['files'], 'bytes' => $m['bytes']]) {
    $steps[] = 'Restored files could not be verified';
    return false;
  }
  $steps[] = "Original files restored ({$m['files']} files)";
  return true;
}

// Restore, check the site, then remove the backup only if everything is confirmed
function swa_restore_flow(&$m, &$steps) {
  swa_progress($m['job'], 90);
  $m['state'] = 'restoring';
  swa_manifest_save($m);
  if (!swa_restore($m, $steps)) {
    $m['state'] = 'recovery_required';
    swa_manifest_save($m);
    $steps[] = 'Backup kept for manual recovery';
    return 'recovery_required';
  }
  list($ok, $detail) = swa_health($m['home'] ?? null);
  $steps[] = "Health check after restore: $detail";
  if (!$ok) {
    $m['state'] = 'recovery_required';
    swa_manifest_save($m);
    $steps[] = 'Site still unhealthy, backup kept';
    return 'recovery_required';
  }
  swa_drop_backup($m);
  $steps[] = 'Backup removed';
  return 'restored';
}

// ---- Progress (percent) for the running update, read by SiteWatch through rescue.php
function swa_progress($job, $pct) {
  if (swa_job_id($job)) @file_put_contents(swa_data('progress') . "/$job.json", json_encode(['pct' => (int) $pct, 'time' => time()]));
}

function swa_progress_get($job) {
  if (!swa_job_id($job)) return null;
  if (swa_result($job)) return 100;
  $f = swa_data('progress') . "/$job.json";
  return is_file($f) ? (int) (json_decode((string) file_get_contents($f), true)['pct'] ?? 0) : null;
}

// ---- Results let SiteWatch learn the outcome of a job even if its connection dropped
function swa_result_save($job, $r) {
  $dir = swa_data('results');
  file_put_contents("$dir/$job.json", json_encode($r));
  @unlink(swa_data('progress') . "/$job.json");
  foreach (glob("$dir/*.json") ?: [] as $f) if (filemtime($f) < time() - 7 * 86400) @unlink($f);
}

function swa_result($job) {
  $f = swa_data('results') . "/$job.json";
  return is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
}

// Works out what happened to a job and finishes it safely if its process died
function swa_resolve($job) {
  if (!swa_job_id($job)) return ['status' => 'unknown', 'message' => 'Invalid job'];
  if ($r = swa_result($job)) return $r;
  $m = swa_manifest($job);
  if (!$m) return ['status' => 'unknown', 'message' => 'The update never started on the server'];
  $lock = swa_lock_job("{$m['type']}-{$m['slug']}");
  if ($lock && $lock['job'] === $job && $lock['alive']) return ['status' => 'running'];

  $steps = ['Interrupted update found, checking the site'];
  $now = swa_version($m['target'], $m['type']);
  list($ok, $detail) = swa_health($m['home'] ?? null);
  $steps[] = "Health check: $detail";
  if ($m['state'] === 'copying') {
    swa_drop_backup($m);
    $status = 'failed';
    $steps[] = 'Interrupted while backing up, original files untouched';
  } elseif ($ok && $now && $now !== $m['from']) {
    swa_drop_backup($m);
    $status = 'successful';
    $steps[] = "Update had completed ($now), backup removed";
  } elseif ($ok && $now === $m['from'] && swa_stats($m['target']) === ['files' => $m['files'], 'bytes' => $m['bytes']]) {
    swa_drop_backup($m);
    $status = 'failed';
    $steps[] = 'Original files unchanged, backup removed';
  } else {
    $status = swa_restore_flow($m, $steps);
  }
  $r = ['status' => $status, 'from' => $m['from'], 'to' => $status === 'successful' ? $now : $m['from'],
    'message' => end($steps), 'steps' => $steps, 'was_active' => $m['was_active'] ?? false, 'item' => $m['item']];
  if ($lock && $lock['job'] === $job) @unlink(swa_lock_path("{$m['type']}-{$m['slug']}"));
  swa_result_save($job, $r);
  return $r;
}

// ---- Maintenance mode (.maintenance in the WordPress root)
function swa_maintenance($root) {
  $file = "$root/.maintenance";
  if (!is_file($file)) return ['exists' => false];
  $started = preg_match('/\$upgrading\s*=\s*(\d+)/', (string) file_get_contents($file), $m) ? (int) $m[1] : filemtime($file);
  return ['exists' => true, 'age' => max(0, time() - $started), 'locks' => swa_locks_active()];
}

// Removes .maintenance only when it is older than the timeout and no update is running
function swa_clear_maintenance($root, $timeoutMin) {
  $info = swa_maintenance($root);
  if (!$info['exists']) return ['status' => 'not_found', 'message' => 'Site is not in maintenance mode'];
  if ($info['locks'] > 0) return ['status' => 'busy', 'message' => 'An update is still running, maintenance left in place'];
  if ($info['age'] < max(1, $timeoutMin) * 60) return ['status' => 'too_recent', 'message' => 'Maintenance mode is recent, an update may still be running'];
  if (!@unlink("$root/.maintenance")) return ['status' => 'failed', 'message' => 'Could not remove .maintenance'];
  list($ok, $detail) = swa_health();
  return ['status' => $ok ? 'cleared' : 'cleared_unhealthy', 'message' => "Stale .maintenance removed. $detail", 'age' => $info['age']];
}

// ---- Error logs: only the entries written between $age and $end seconds ago, repeats grouped, secrets removed
function swa_log_files() {
  $root = swa_wp_root();
  $content = swa_content_dir();
  $files = [(string) ini_get('error_log'), "$root/error_log", "$root/php_errorlog", "$root/wp-admin/error_log", "$content/debug.log"];
  $conf = is_file("$root/wp-config.php") ? "$root/wp-config.php" : dirname($root) . '/wp-config.php';
  if (preg_match('/^\s*define\(\s*[\'"]WP_DEBUG_LOG[\'"]\s*,\s*[\'"]([^\'"]+)[\'"]/m', (string) @file_get_contents($conf), $m)) $files[] = $m[1];
  $files = array_merge($files, glob("$content/uploads/wc-logs/fatal-errors-*.log") ?: []); // WooCommerce
  $out = [];
  foreach ($files as $f) {
    if ($f !== '' && preg_match('#^(/|[A-Za-z]:)#', $f) && @is_file($f) && @is_readable($f)) $out[(string) realpath($f)] = true;
  }
  return array_keys($out);
}

function swa_log_clean($s) {
  $s = preg_replace('/ CONTEXT: \{.*$/s', '', $s);
  $s = preg_replace('/^(#\d+ .*?(?:\(\d+\)|\[internal function\]): [^(\n]*\().+\)$/m', '$1...)', $s); // call arguments can hold passwords
  $s = preg_replace('/((?:pass(?:word|wd)?|pwd|secret|token|api_?key|authorization)[\'"]?\s*(?:=>|=|:)\s*)(?!YES|NO)[\'"]?[^\s\'",;&)]+/i', '$1***', $s);
  $s = preg_replace('#(://[^/\s:@]+:)[^@\s/]+@#', '$1***@', $s);
  $s = preg_replace('/[\w.+-]+@[\w-]+\.[\w.-]+/', '***', $s);
  $s = trim(str_replace(rtrim(swa_wp_root(), '/') . '/', '', $s));
  if (strlen($s) > 4000) $s = substr($s, 0, 4000) . "\n...";
  return function_exists('mb_convert_encoding') ? mb_convert_encoding($s, 'UTF-8', 'UTF-8') : $s;
}

function swa_logs($age, $end = 0) {
  $since = time() - max(60, min(30 * 86400, (int) $age));
  $until = time() - max(0, (int) $end);
  $files = swa_log_files();
  $found = [];
  foreach ($files as $file) {
    if (filemtime($file) < $since) continue;
    $size = filesize($file);
    $text = (string) @file_get_contents($file, false, null, max(0, $size - 1048576)); // the last 1 MB
    // An entry starts with a time stamp: "[30-Dec-2026 03:18:00 UTC] " or "2026-12-30T03:18:00+00:00 ". Lines without one belong to it.
    $parts = preg_split('/^(?:\[(\d{2}-\w{3}-\d{4} \d{2}:\d{2}:\d{2}[^\]]*)\]|(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\S*)) /m', $text, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY);
    $time = 0;
    foreach ($parts ?: [] as $p) {
      if (preg_match('/^\d{2}-\w{3}-\d{4} \d{2}:|^\d{4}-\d{2}-\d{2}T\d{2}:\S*$/', $p) && strlen($p) < 60) { $time = (int) strtotime($p); continue; }
      $t = $time;
      $time = 0;
      if ($t < $since || $t > $until || preg_match('/^PHP (Notice|Deprecated|Strict)/', $p)) continue;
      $level = preg_match('/^(PHP (Fatal|Parse|Recoverable|Core|Compile)|CRITICAL|EMERGENCY)|critical error/i', $p) ? 'fatal'
        : (preg_match('/database error|Error establishing|allowed memory|maximum execution/i', $p) ? 'error' : (preg_match('/^PHP Warning/', $p) ? 'warning' : 'info'));
      $p = swa_log_clean($p);
      if ($p === '') continue;
      $k = md5($p);
      if (!isset($found[$k])) $found[$k] = ['level' => $level, 'text' => $p, 'count' => 0, 'first' => $t, 'last' => $t, 'file' => basename($file)];
      $found[$k]['count']++;
      $found[$k]['first'] = min($found[$k]['first'], $t);
      $found[$k]['last'] = max($found[$k]['last'], $t);
    }
  }
  // Keep the 100 most serious, then show them in the order they happened
  $rank = ['fatal' => 0, 'error' => 1, 'warning' => 2, 'info' => 3];
  usort($found, function ($a, $b) use ($rank) { return [$rank[$a['level']], $a['first']] <=> [$rank[$b['level']], $b['first']]; });
  $found = array_slice($found, 0, 100);
  usort($found, function ($a, $b) { return $a['first'] <=> $b['first']; });
  return ['now' => time(), 'files' => count($files), 'entries' => $found];
}
