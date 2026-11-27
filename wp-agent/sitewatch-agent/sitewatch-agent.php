<?php
/**
 * Plugin Name: SiteWatch Agent
 * Description: Lets the SiteWatch desktop app check and safely update plugins and themes on this site.
 * Version: 1.0.5
 * Author: AAAPOS
 * Author URI: https://aaapos.com
 * Requires PHP: 7.2
 */
if (!defined('ABSPATH')) exit;
require_once __DIR__ . '/lib.php';
define('SWA_VERSION', '1.0.5');

// ---- Setup: a random key is created on activation and shown on the settings page
function swa_ensure_config($regenerate = false) {
  $cfg = swa_config();
  if ($regenerate || empty($cfg['key'])) $cfg['key'] = bin2hex(random_bytes(32));
  $cfg['home'] = home_url();
  swa_save_config($cfg);
  return $cfg;
}
register_activation_hook(__FILE__, 'swa_ensure_config');

// Open the AAAPOS link on the Plugins page in a new tab
add_filter('plugin_row_meta', function ($meta, $file) {
  if ($file !== plugin_basename(__FILE__)) return $meta;
  return array_map(function ($m) { return str_replace('<a href=', '<a target="_blank" rel="noopener noreferrer" href=', $m); }, $meta);
}, 10, 2);

add_action('admin_menu', function () {
  add_options_page('SiteWatch Agent', 'SiteWatch Agent', 'manage_options', 'sitewatch-agent', 'swa_settings_page');
});

function swa_settings_page() {
  if (!current_user_can('manage_options')) return;
  if (isset($_POST['swa_regen']) && check_admin_referer('swa_regen')) {
    swa_ensure_config(true);
    echo '<div class="notice notice-success"><p>New key created. Update it in SiteWatch.</p></div>';
  }
  $cfg = swa_ensure_config();
  echo '<div class="wrap"><h1>SiteWatch Agent</h1><p>In SiteWatch, add this site with the URL and key below.</p><table class="form-table">';
  echo '<tr><th>Site URL</th><td><input class="regular-text" readonly value="' . esc_attr(home_url()) . '" onclick="this.select()"></td></tr>';
  echo '<tr><th>Agent key</th><td><input class="large-text code" readonly value="' . esc_attr($cfg['key']) . '" onclick="this.select()"></td></tr></table>';
  echo '<form method="post">';
  wp_nonce_field('swa_regen');
  echo '<p><button class="button" name="swa_regen" value="1" onclick="return confirm(\'Replace the key? SiteWatch will need the new one.\')">Generate new key</button></p></form></div>';
}

// ---- REST API (signed). Uses ?rest_route= so it works without pretty permalinks.
add_action('rest_api_init', function () {
  register_rest_route('sitewatch/v1', '/ping', ['methods' => 'GET', 'permission_callback' => '__return_true',
    'callback' => function () { return ['sitewatch' => 'ok']; }]);
  $routes = ['status' => ['GET', 'swa_api_status'], 'update' => ['POST', 'swa_api_update'], 'resolve' => ['POST', 'swa_api_resolve']];
  foreach ($routes as $name => $r) {
    register_rest_route('sitewatch/v1', "/$name", ['methods' => $r[0], 'callback' => $r[1],
      'permission_callback' => function ($req) use ($name) {
        $ok = swa_auth($req->get_method(), "/sitewatch/v1/$name", $req->get_body());
        return $ok === true ? true : new WP_Error('sitewatch_auth', $ok, ['status' => 401]);
      }]);
  }
});

function swa_admin_includes() {
  require_once ABSPATH . 'wp-admin/includes/file.php';
  require_once ABSPATH . 'wp-admin/includes/misc.php';
  require_once ABSPATH . 'wp-admin/includes/plugin.php';
  require_once ABSPATH . 'wp-admin/includes/theme.php';
  require_once ABSPATH . 'wp-admin/includes/update.php';
  require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
}

// Makes sure WordPress's list of available updates exists. A forced check keeps the old list
// if wordpress.org can't be reached, instead of deleting it first and showing nothing.
function swa_check_updates($force) {
  foreach (['update_plugins' => 'wp_update_plugins', 'update_themes' => 'wp_update_themes'] as $key => $fn) {
    $t = get_site_transient($key);
    if ($force && is_object($t)) {
      $t->last_checked = 0;
      set_site_transient($key, $t);
    }
    if ($force || !is_object($t) || empty($t->checked)) $fn();
  }
}

function swa_api_status($req) {
  swa_admin_includes();
  swa_ensure_config();
  swa_check_updates((bool) $req->get_param('refresh'));
  $pu = get_site_transient('update_plugins');
  $tu = get_site_transient('update_themes');
  $plugins = [];
  foreach (get_plugins() as $file => $p) {
    $new = $pu->response[$file]->new_version ?? null;
    if ($new && version_compare($new, $p['Version'], '<=')) $new = null;
    $plugins[] = ['file' => $file, 'name' => $p['Name'], 'version' => $p['Version'], 'update' => $new,
      'active' => is_plugin_active($file), 'agent' => $file === plugin_basename(__FILE__)];
  }
  $themes = [];
  $active = get_stylesheet();
  foreach (wp_get_themes() as $slug => $t) {
    $themes[] = ['file' => $slug, 'name' => $t->get('Name'), 'version' => $t->get('Version'),
      'update' => swa_newer($tu->response[$slug]['new_version'] ?? null, $t->get('Version')), 'active' => $slug === $active || $slug === get_template()];
  }
  global $wp_version;
  return ['name' => get_bloginfo('name'), 'home' => home_url(), 'wp' => $wp_version, 'php' => PHP_VERSION, 'agent' => SWA_VERSION,
    'rescue' => plugins_url('rescue.php', __FILE__), 'direct' => get_filesystem_method() === 'direct',
    'plugins' => $plugins, 'themes' => $themes, 'maintenance' => swa_maintenance(ABSPATH), 'backups' => swa_manifests()];
}

function swa_newer($new, $installed) { return $new && version_compare($new, $installed, '>') ? $new : null; }

// WordPress deletes its update list after every upgrade, so fetch it again when an item is missing
function swa_offer($type, $item) {
  $key = $type === 'theme' ? 'update_themes' : 'update_plugins';
  $get = function () use ($key, $type, $item) {
    $t = get_site_transient($key);
    if ($type === 'theme') return $t->response[$item]['new_version'] ?? null;
    return isset($t->response[$item]) ? $t->response[$item]->new_version : null;
  };
  if ($v = $get()) return $v;
  $type === 'theme' ? wp_update_themes() : wp_update_plugins();
  return $get();
}

function swa_api_resolve($req) {
  $r = swa_resolve((string) $req->get_param('job'));
  // Files restored by an interrupted job: make sure a previously active plugin is active again
  if (($r['status'] ?? '') === 'restored' && !empty($r['was_active']) && strpos($r['item'], '/') !== false) {
    swa_admin_includes();
    if (!is_plugin_active($r['item'])) activate_plugin($r['item'], '', false, true);
  }
  return $r;
}

// Upgrader skin that reports each stage of WordPress's update as a percentage
function swa_skin($job) {
  if (!class_exists('SWA_Skin')) {
    class SWA_Skin extends WP_Ajax_Upgrader_Skin {
      public $swa_job = '';
      public function feedback($feedback, ...$args) {
        $map = ['downloading_package' => 35, 'unpack_package' => 50, 'installing_package' => 60, 'remove_old' => 65, 'process_success' => 80];
        if (is_string($feedback) && isset($map[$feedback])) swa_progress($this->swa_job, $map[$feedback]);
        parent::feedback($feedback, ...$args);
      }
    }
  }
  $skin = new SWA_Skin();
  $skin->swa_job = $job;
  return $skin;
}

function swa_api_update($req) {
  @set_time_limit(0);
  ignore_user_abort(true); // keep going if SiteWatch disconnects; it collects the result later
  swa_admin_includes();
  swa_ensure_config();
  $type = $req->get_param('type') === 'theme' ? 'theme' : 'plugin';
  $item = (string) $req->get_param('item');
  $job = (string) $req->get_param('job');
  $fail = function ($msg) { return ['status' => 'failed', 'message' => $msg, 'steps' => [$msg]]; };

  if (!swa_job_id($job)) return $fail('Invalid job id');
  if (get_filesystem_method() !== 'direct') return $fail('WordPress cannot write files directly on this server');
  if ($type === 'plugin') {
    $all = get_plugins();
    if (!isset($all[$item])) return $fail('Plugin not found');
    if ($item === plugin_basename(__FILE__)) return $fail('The agent cannot update itself');
    $slug = dirname($item) === '.' ? $item : dirname($item);
    $root = WP_PLUGIN_DIR;
    $from = $all[$item]['Version'];
    $name = $all[$item]['Name'];
    $wasActive = is_plugin_active($item);
  } else {
    $theme = wp_get_theme($item);
    if (!$theme->exists()) return $fail('Theme not found');
    $slug = $item;
    $root = get_theme_root($item);
    $from = $theme->get('Version');
    $name = $theme->get('Name');
    $wasActive = false;
  }
  $target = "$root/$slug";
  $lockKey = "$type-$slug";
  $steps = [];
  $log = function ($msg) use (&$steps, $lockKey) { $steps[] = $msg; swa_lock_touch($lockKey); };

  if (!swa_valid_name($slug)) return $fail('Unsafe folder name');
  $offer = swa_offer($type, $item);
  if (!$offer || version_compare($offer, $from, '<=')) return $fail('No update available for this item');
  // Finish any earlier interrupted job for the same item before starting
  foreach (swa_manifests() as $old) {
    if ($old['type'] !== $type || $old['slug'] !== $slug || $old['job'] === $job) continue;
    $prev = swa_resolve($old['job']);
    if ($prev['status'] === 'running') return $fail('Another update of this item is already running');
    $steps[] = "Earlier interrupted update resolved: {$prev['status']}";
  }
  if (!swa_lock_acquire($lockKey, $job)) return $fail('Another update of this item is already running');
  swa_progress($job, 5);

  $m = null;
  $status = 'failed';
  $to = $from;
  try {
    $m = swa_backup($job, $type, $item, $slug, $target, $root, ['from' => $from, 'was_active' => $wasActive, 'home' => home_url()]);
    $log("Backup created ({$m['files']} files)");
    swa_progress($job, 25);
    $m['state'] = 'updating';
    swa_manifest_save($m);

    WP_Filesystem();
    $skin = swa_skin($job);
    $upgrader = $type === 'plugin' ? new Plugin_Upgrader($skin) : new Theme_Upgrader($skin);
    $log("Updating $name from $from");
    $res = $upgrader->bulk_upgrade([$item], ['clear_update_cache' => false]); // keep the update list for the next item
    $r = is_array($res) ? ($res[$item] ?? null) : $res;
    $errors = $skin->get_errors();
    $error = is_wp_error($r) ? $r->get_error_message() : ($errors->has_errors() ? $errors->get_error_message() : (!$r ? 'Update failed' : ''));
    $log($error ? "Update reported an error: $error" : 'Update finished');

    if ($type === 'plugin') {
      wp_clean_plugins_cache();
      if ($wasActive && file_exists(WP_PLUGIN_DIR . "/$item") && !is_plugin_active($item)) {
        activate_plugin($item, '', false, true);
        $log('Plugin reactivated');
      }
    } else {
      wp_clean_themes_cache();
    }
    $now = swa_version($target, $type);
    swa_progress($job, 85);
    list($ok, $detail) = swa_health(home_url());
    $log("Health check: $detail");

    if (!$error && $ok && $now && $now !== $from) {
      swa_drop_backup($m);
      $log("Updated to $now, backup removed");
      $status = 'successful';
      $to = $now;
    } elseif ($ok && $now === $from && swa_stats($target) === ['files' => $m['files'], 'bytes' => $m['bytes']]) {
      swa_drop_backup($m);
      $log($error ? 'Original files unchanged, backup removed' : 'No update was installed, backup removed');
    } else {
      $status = swa_restore_flow($m, $steps);
      if ($status === 'restored' && $wasActive && !is_plugin_active($item)) activate_plugin($item, '', false, true);
    }
  } catch (Throwable $e) {
    $log('Error: ' . $e->getMessage());
    if ($m && file_exists(swa_backup_dir($job))) $status = swa_restore_flow($m, $steps);
  } finally {
    swa_lock_release($lockKey, $job);
  }
  $result = ['status' => $status, 'from' => $from, 'to' => $to, 'message' => end($steps), 'steps' => $steps, 'item' => $item];
  swa_result_save($job, $result);
  return $result;
}