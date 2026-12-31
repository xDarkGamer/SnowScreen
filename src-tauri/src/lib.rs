mod hit_test;
mod tray_icon;
mod win32;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use hit_test::{
    physical_to_logical_local, point_in_ui_rects, sanitize_media_rects, sanitize_ui_rects,
    topmost_media_at, DoubleClickTracker, DragHoldTracker, MediaRect, UiRect, UI_HIT_PAD_DIP,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::image::Image;
use tauri::menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const MAX_MEDIA_FILE_BYTES: u64 = 50 * 1024 * 1024;
const MAX_PROJECT_FILE_BYTES: u64 = 100 * 1024 * 1024;
const BLUR_RELEASE_GRACE_MS: u128 = 250;
const DIALOG_RELEASE_GRACE_MS: u64 = 120;
const CAPTURE_HIDE_DELAY_MS: u64 = 200;
const TRAY_ID: &str = "snowscreen-tray";

struct OverlayState {
    is_click_through: bool,
    is_overlay_visible: bool,
    is_dialog_open: bool,
    is_capturing: bool,
    spotlight_enabled: bool,
    is_ui_interaction_locked: bool,
    last_applied_ignore: Option<bool>,
    last_draw_mode_at: Instant,
    active_monitor_index: usize,
    ui_rects: Vec<UiRect>,
    media_rects: Vec<MediaRect>,
    revealed: bool,
}

impl Default for OverlayState {
    fn default() -> Self {
        Self {
            is_click_through: true,
            is_overlay_visible: true,
            is_dialog_open: false,
            is_capturing: false,
            spotlight_enabled: false,
            is_ui_interaction_locked: false,
            last_applied_ignore: None,
            last_draw_mode_at: Instant::now(),
            active_monitor_index: 0,
            ui_rects: Vec::new(),
            media_rects: Vec::new(),
            revealed: false,
        }
    }
}

type SharedState = Arc<Mutex<OverlayState>>;

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
struct CursorPosDto {
    x: f64,
    y: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct BoundsDto {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct InitialStateDto {
    is_click_through: bool,
    is_overlay_visible: bool,
    platform: String,
    bounds: BoundsDto,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FileFilterDto {
    name: String,
    extensions: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFilePayload {
    default_file_name: String,
    filters: Vec<FileFilterDto>,
    content: String,
    encoding: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveFileResult {
    canceled: bool,
    file_path: Option<String>,
    error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenProjectResult {
    canceled: bool,
    file_path: Option<String>,
    content: Option<String>,
    error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenMediaFileEntry {
    name: String,
    mime_type: String,
    data_url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenMediaFilesResult {
    canceled: bool,
    files: Option<Vec<OpenMediaFileEntry>>,
    skipped: Option<Vec<String>>,
    error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CaptureDesktopResult {
    ok: bool,
    data_url: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    error: Option<String>,
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn media_mime_from_ext(ext: &str) -> &'static str {
    match ext {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => "image/png",
    }
}

fn set_topmost(window: &WebviewWindow, topmost: bool) {
    let _ = window.set_always_on_top(topmost);
    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = window.hwnd() {
        win32::set_window_topmost(hwnd.0 as isize, topmost);
    }
}

fn get_active_monitor_rect(window: &WebviewWindow, monitor_index: usize) -> (i32, i32, u32, u32, usize) {
    if let Ok(monitors) = window.available_monitors() {
        if !monitors.is_empty() {
            let idx = if monitor_index < monitors.len() {
                monitor_index
            } else {
                0
            };
            let m = &monitors[idx];
            let pos = m.position();
            let size = m.size();
            return (pos.x, pos.y, size.width, size.height, idx);
        }
    }

    if let Ok(Some(primary)) = window.primary_monitor() {
        let pos = primary.position();
        let size = primary.size();
        return (pos.x, pos.y, size.width, size.height, 0);
    }

    (0, 0, 1280, 720, 0)
}

fn apply_monitor_bounds(window: &WebviewWindow, monitor_index: usize) -> BoundsDto {
    let (x, y, width, height, _resolved_idx) = get_active_monitor_rect(window, monitor_index);
    let _ = window.set_resizable(true);
    let _ = window.set_position(PhysicalPosition::new(x, y));
    let _ = window.set_size(PhysicalSize::new(width, height));
    let _ = window.set_resizable(false);
    BoundsDto { x, y, width, height }
}

fn rebuild_tray_menu(app: &AppHandle, shared: &SharedState) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };

    let (is_click_through, is_visible, active_idx) = {
        let st = shared.lock().unwrap();
        (st.is_click_through, st.is_overlay_visible, st.active_monitor_index)
    };

    let icon_rgba = tray_icon::create_snowflake_rgba(!is_click_through && is_visible);
    let _ = tray.set_icon(Some(Image::new_owned(icon_rgba, 32, 32)));
    let tooltip = format!(
        "SnowScreen — {}",
        if !is_visible {
            "Gizli"
        } else if is_click_through {
            "Geçiş Modu"
        } else {
            "Çizim Modu"
        }
    );
    let _ = tray.set_tooltip(Some(tooltip));

    let status_text = if !is_visible {
        "Durum: Gizli"
    } else if is_click_through {
        "Durum: Geçiş Modu (Click-Through)"
    } else {
        "Durum: Çizim Modu (Aktif)"
    };
    let toggle_vis_text = if is_visible {
        "Overlay Gizle (Ctrl+Shift+H)"
    } else {
        "Overlay Göster (Ctrl+Shift+H)"
    };
    let toggle_mode_text = if is_click_through {
        "Çizim Moduna Geç (Ctrl+Shift+D)"
    } else {
        "Geçiş Moduna Geç (Ctrl+Shift+D)"
    };

    let Ok(status_item) = MenuItemBuilder::with_id("status", status_text)
        .enabled(false)
        .build(app)
    else {
        return;
    };
    let Ok(vis_item) = MenuItemBuilder::with_id("toggle-visibility", toggle_vis_text).build(app)
    else {
        return;
    };
    let Ok(mode_item) = MenuItemBuilder::with_id("toggle-mode", toggle_mode_text).build(app) else {
        return;
    };
    let Ok(clear_item) =
        MenuItemBuilder::with_id("clear-canvas", "Tuvali Temizle (Ctrl+Shift+Backspace)").build(app)
    else {
        return;
    };
    let Ok(quit_item) = MenuItemBuilder::with_id("quit", "Çıkış").build(app) else {
        return;
    };
    let Ok(sep1) = PredefinedMenuItem::separator(app) else {
        return;
    };
    let Ok(sep2) = PredefinedMenuItem::separator(app) else {
        return;
    };

    let mut builder = MenuBuilder::new(app)
        .item(&status_item)
        .item(&sep1)
        .item(&vis_item)
        .item(&mode_item)
        .item(&clear_item);

    if let Some(window) = app.get_webview_window("main") {
        if let Ok(monitors) = window.available_monitors() {
            if monitors.len() > 1 {
                let mut sub = SubmenuBuilder::new(app, "Monitör");
                for (idx, m) in monitors.iter().enumerate() {
                    let s = m.size();
                    let label = format!("Ekran {} ({}×{})", idx + 1, s.width, s.height);
                    if let Ok(item) = CheckMenuItemBuilder::with_id(format!("monitor:{idx}"), label)
                        .checked(idx == active_idx)
                        .build(app)
                    {
                        sub = sub.item(&item);
                    }
                }
                if let Ok(submenu) = sub.build() {
                    builder = builder.item(&submenu);
                }
            }
        }
    }

    if let Ok(menu) = builder.item(&sep2).item(&quit_item).build() {
        let _ = tray.set_menu(Some(menu));
    }
}

fn apply_ignore_if_changed(window: &WebviewWindow, shared: &SharedState, ignore: bool) {
    let mut should_apply = false;
    {
        let mut st = shared.lock().unwrap();
        if st.last_applied_ignore != Some(ignore) {
            st.last_applied_ignore = Some(ignore);
            should_apply = true;
        }
    }
    if should_apply {
        let _ = window.set_ignore_cursor_events(ignore);
    }
}

fn get_cursor_local(window: &WebviewWindow) -> Option<(f64, f64)> {
    let (cx, cy) = win32::get_cursor_pos()?;
    let pos = window
        .inner_position()
        .or_else(|_| window.outer_position())
        .ok()?;
    let scale = window.scale_factor().unwrap_or(1.0);
    Some(physical_to_logical_local(cx, cy, pos.x, pos.y, scale))
}

fn sync_mouse_events(app: &AppHandle, shared: &SharedState) -> (bool, bool, Option<(f64, f64)>) {
    sync_mouse_events_with_hold(app, shared, false)
}

fn sync_mouse_events_with_hold(
    app: &AppHandle,
    shared: &SharedState,
    native_hold: bool,
) -> (bool, bool, Option<(f64, f64)>) {
    let Some(window) = app.get_webview_window("main") else {
        return (false, false, None);
    };

    let (is_click_through, is_visible, is_dialog_open, is_capturing, is_locked, ui_rects) = {
        let st = shared.lock().unwrap();
        (
            st.is_click_through,
            st.is_overlay_visible,
            st.is_dialog_open,
            st.is_capturing,
            st.is_ui_interaction_locked,
            st.ui_rects.clone(),
        )
    };

    if !is_visible || is_capturing {
        return (false, false, None);
    }

    if !is_click_through || is_dialog_open {
        apply_ignore_if_changed(&window, shared, false);
        return (true, true, None);
    }

    let cursor_local = get_cursor_local(&window);
    let over_ui_rect = cursor_local
        .map(|(lx, ly)| point_in_ui_rects(lx, ly, &ui_rects, UI_HIT_PAD_DIP))
        .unwrap_or(false);

    let capture = is_locked || native_hold || over_ui_rect;
    apply_ignore_if_changed(&window, shared, !capture);
    (over_ui_rect, capture, cursor_local)
}

fn set_click_through_mode(app: &AppHandle, shared: &SharedState, enabled: bool) -> bool {
    {
        let mut st = shared.lock().unwrap();
        st.is_click_through = enabled;
        st.last_applied_ignore = None;
        if enabled {
            st.is_ui_interaction_locked = false;
        } else {
            st.last_draw_mode_at = Instant::now();
        }
    }

    if let Some(window) = app.get_webview_window("main") {
        let is_visible = shared.lock().unwrap().is_overlay_visible;
        if enabled {
            sync_mouse_events(app, shared);
        } else if is_visible {
            apply_ignore_if_changed(&window, shared, false);
            let _ = window.show();
            let _ = window.set_focus();
            set_topmost(&window, true);
        }
    }

    rebuild_tray_menu(app, shared);
    let _ = app.emit("mode-changed", enabled);
    enabled
}

fn toggle_overlay_visibility(app: &AppHandle, shared: &SharedState) -> bool {
    let (next_visible, is_click_through) = {
        let mut st = shared.lock().unwrap();
        st.is_overlay_visible = !st.is_overlay_visible;
        st.last_applied_ignore = None;
        if !st.is_overlay_visible {
            st.is_ui_interaction_locked = false;
        } else if !st.is_click_through {
            st.last_draw_mode_at = Instant::now();
        }
        (st.is_overlay_visible, st.is_click_through)
    };

    if let Some(window) = app.get_webview_window("main") {
        if next_visible {
            let _ = window.show();
            set_topmost(&window, true);
            if is_click_through {
                sync_mouse_events(app, shared);
            } else {
                apply_ignore_if_changed(&window, shared, false);
                let _ = window.set_focus();
            }
        } else {
            let _ = window.hide();
        }
    }

    rebuild_tray_menu(app, shared);
    let _ = app.emit("visibility-changed", next_visible);
    next_visible
}

fn reveal_window_impl(app: &AppHandle, shared: &SharedState) {
    let (already, monitor_idx, is_click_through) = {
        let mut st = shared.lock().unwrap();
        if st.revealed {
            (true, st.active_monitor_index, st.is_click_through)
        } else {
            st.revealed = true;
            st.last_applied_ignore = None;
            (false, st.active_monitor_index, st.is_click_through)
        }
    };
    if already {
        return;
    }

    if let Some(window) = app.get_webview_window("main") {
        apply_monitor_bounds(&window, monitor_idx);
        apply_ignore_if_changed(&window, shared, is_click_through);
        let _ = window.show();
        set_topmost(&window, true);
        // Re-apply after show so Windows does not drop WS_EX_TRANSPARENT during reveal
        shared.lock().unwrap().last_applied_ignore = None;
        sync_mouse_events(app, shared);
    }
    rebuild_tray_menu(app, shared);
}

fn try_begin_dialog_state(app: &AppHandle, shared: &SharedState) -> bool {
    {
        let mut st = shared.lock().unwrap();
        if st.is_dialog_open {
            return false;
        }
        st.is_dialog_open = true;
        st.is_ui_interaction_locked = false;
        st.last_applied_ignore = None;
    }
    if let Some(window) = app.get_webview_window("main") {
        apply_ignore_if_changed(&window, shared, false);
        set_topmost(&window, false);
    }
    true
}

fn end_dialog_state(app: &AppHandle, shared: &SharedState) {
    let (is_visible, is_click_through) = {
        let mut st = shared.lock().unwrap();
        if !st.is_click_through && st.is_overlay_visible {
            st.last_draw_mode_at = Instant::now();
        }
        (st.is_overlay_visible, st.is_click_through)
    };
    if let Some(window) = app.get_webview_window("main") {
        if is_visible {
            set_topmost(&window, true);
            if !is_click_through {
                let _ = window.set_focus();
            }
        }
    }

    let app_clone = app.clone();
    let shared_clone = Arc::clone(shared);
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(DIALOG_RELEASE_GRACE_MS));
        let (is_visible, is_click_through) = {
            let mut st = shared_clone.lock().unwrap();
            st.is_dialog_open = false;
            st.last_applied_ignore = None;
            if !st.is_click_through && st.is_overlay_visible {
                st.last_draw_mode_at = Instant::now();
            }
            (st.is_overlay_visible, st.is_click_through)
        };
        if is_visible && !is_click_through {
            if let Some(window) = app_clone.get_webview_window("main") {
                apply_ignore_if_changed(&window, &shared_clone, false);
                let _ = window.set_focus();
            }
        } else {
            sync_mouse_events(&app_clone, &shared_clone);
        }
    });
}

fn spawn_hit_test_thread(app: AppHandle, shared: SharedState) {
    thread::spawn(move || {
        let mut dbl_tracker = DoubleClickTracker::default();
        let mut drag_tracker = DragHoldTracker::default();
        let mut last_cursor_emitted: Option<(f64, f64)> = None;

        loop {
            let (
                is_click_through,
                is_visible,
                is_dialog_open,
                is_capturing,
                spotlight_enabled,
                is_locked,
                ui_rects,
                media_rects,
            ) = {
                let st = shared.lock().unwrap();
                (
                    st.is_click_through,
                    st.is_overlay_visible,
                    st.is_dialog_open,
                    st.is_capturing,
                    st.spotlight_enabled,
                    st.is_ui_interaction_locked,
                    st.ui_rects.clone(),
                    st.media_rects.clone(),
                )
            };

            if is_click_through && is_visible && !is_dialog_open && !is_capturing {
                if let Some(window) = app.get_webview_window("main") {
                    let cursor_local = get_cursor_local(&window);
                    let is_down = win32::is_left_mouse_down();
                    let over_ui_rect = cursor_local
                        .map(|(lx, ly)| point_in_ui_rects(lx, ly, &ui_rects, UI_HIT_PAD_DIP))
                        .unwrap_or(false);

                    let (capture, outside_click, falling_edge) =
                        drag_tracker.update(over_ui_rect, is_down, is_locked);

                    if falling_edge {
                        let mut st = shared.lock().unwrap();
                        st.is_ui_interaction_locked = false;
                    }

                    apply_ignore_if_changed(&window, &shared, !capture);

                    if outside_click {
                        let _ = app.emit("outside-click", ());
                    }

                    if spotlight_enabled {
                        if let Some((lx, ly)) = cursor_local {
                            let moved = match last_cursor_emitted {
                                Some((px, py)) => (lx - px).hypot(ly - py) >= 0.5,
                                None => true,
                            };
                            if moved {
                                last_cursor_emitted = Some((lx, ly));
                                let _ = app.emit("cursor-moved", CursorPosDto { x: lx, y: ly });
                            }
                        }
                    } else {
                        last_cursor_emitted = None;
                    }

                    if !capture {
                        if let Some((lx, ly)) = cursor_local {
                            let hit_id = topmost_media_at(lx, ly, &media_rects);
                            if let Some(unlocked_id) = dbl_tracker.update(
                                is_down,
                                lx,
                                ly,
                                now_epoch_ms(),
                                hit_id.as_deref(),
                            ) {
                                let _ = app.emit("media-double-clicked", unlocked_id);
                            }
                        } else {
                            dbl_tracker.reset();
                        }
                    } else {
                        dbl_tracker.reset();
                    }
                }

                let sleep_ms = if spotlight_enabled || drag_tracker.is_holding() {
                    16
                } else {
                    20
                };
                thread::sleep(Duration::from_millis(sleep_ms));
            } else {
                dbl_tracker.reset();
                drag_tracker.reset();
                last_cursor_emitted = None;
                thread::sleep(Duration::from_millis(80));
            }
        }
    });
}

#[tauri::command]
fn get_initial_state(app: AppHandle, shared: State<SharedState>) -> InitialStateDto {
    let (is_click_through, is_overlay_visible, monitor_idx) = {
        let st = shared.lock().unwrap();
        (st.is_click_through, st.is_overlay_visible, st.active_monitor_index)
    };
    let bounds = if let Some(window) = app.get_webview_window("main") {
        let (x, y, width, height, _idx) = get_active_monitor_rect(&window, monitor_idx);
        BoundsDto { x, y, width, height }
    } else {
        BoundsDto { x: 0, y: 0, width: 1280, height: 720 }
    };

    InitialStateDto {
        is_click_through,
        is_overlay_visible,
        platform: std::env::consts::OS.to_string(),
        bounds,
    }
}

#[tauri::command]
fn reveal_window(app: AppHandle, shared: State<SharedState>) {
    reveal_window_impl(&app, &shared);
}

#[tauri::command]
fn set_click_through(app: AppHandle, shared: State<SharedState>, enabled: bool) -> bool {
    set_click_through_mode(&app, &shared, enabled)
}

#[tauri::command]
fn toggle_click_through(app: AppHandle, shared: State<SharedState>) -> bool {
    let current = shared.lock().unwrap().is_click_through;
    set_click_through_mode(&app, &shared, !current)
}

#[tauri::command]
fn toggle_visibility(app: AppHandle, shared: State<SharedState>) -> bool {
    toggle_overlay_visibility(&app, &shared)
}

#[tauri::command]
fn set_ui_rects(app: AppHandle, shared: State<SharedState>, rects: Vec<UiRect>) {
    {
        let mut st = shared.lock().unwrap();
        st.ui_rects = sanitize_ui_rects(rects);
    }
    sync_mouse_events(&app, &shared);
}

#[tauri::command]
fn set_media_rects(shared: State<SharedState>, rects: Vec<MediaRect>) {
    let mut st = shared.lock().unwrap();
    st.media_rects = sanitize_media_rects(rects);
}

#[tauri::command]
fn set_ui_interaction_lock(app: AppHandle, shared: State<SharedState>, locked: bool) {
    {
        let mut st = shared.lock().unwrap();
        st.is_ui_interaction_locked = locked;
    }
    sync_mouse_events(&app, &shared);
}

#[tauri::command]
fn ping_pointer_check(app: AppHandle, shared: State<SharedState>) {
    sync_mouse_events(&app, &shared);
}

#[tauri::command]
fn set_spotlight_tracking(app: AppHandle, shared: State<SharedState>, enabled: bool) {
    {
        let mut st = shared.lock().unwrap();
        st.spotlight_enabled = enabled;
    }
    if enabled {
        if let Some(window) = app.get_webview_window("main") {
            if let Some((lx, ly)) = get_cursor_local(&window) {
                let _ = app.emit("cursor-moved", CursorPosDto { x: lx, y: ly });
            }
        }
    }
}

#[tauri::command]
async fn open_media_files(app: AppHandle, shared: State<'_, SharedState>) -> Result<OpenMediaFilesResult, String> {
    let shared_arc = Arc::clone(&shared);
    if !try_begin_dialog_state(&app, &shared_arc) {
        return Ok(OpenMediaFilesResult {
            canceled: true,
            files: None,
            skipped: None,
            error: None,
        });
    }

    let app_for_dialog = app.clone();
    let pick_result = tauri::async_runtime::spawn_blocking(move || {
        app_for_dialog
            .dialog()
            .file()
            .set_title("SnowScreen — Görsel veya GIF Ekle")
            .add_filter("Görseller ve GIF", &["png", "jpg", "jpeg", "webp", "gif"])
            .blocking_pick_files()
    })
    .await
    .map_err(|e| format!("Dosya seçici hatası: {e}"));

    end_dialog_state(&app, &shared_arc);

    let paths = match pick_result {
        Ok(Some(list)) if !list.is_empty() => list,
        Ok(_) => {
            return Ok(OpenMediaFilesResult {
                canceled: true,
                files: None,
                skipped: None,
                error: None,
            })
        }
        Err(err) => {
            return Ok(OpenMediaFilesResult {
                canceled: false,
                files: None,
                skipped: None,
                error: Some(err),
            })
        }
    };

    let mut files = Vec::new();
    let mut skipped = Vec::new();

    for file_path in paths {
        let Ok(path_buf) = file_path.into_path() else {
            continue;
        };
        let name = path_buf
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "gorsel.png".to_string());

        let meta_ok = fs::metadata(&path_buf)
            .map(|m| m.len() <= MAX_MEDIA_FILE_BYTES)
            .unwrap_or(false);
        if !meta_ok {
            skipped.push(name);
            continue;
        }

        match fs::read(&path_buf) {
            Ok(bytes) => {
                let ext = path_buf
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase())
                    .unwrap_or_else(|| "png".to_string());
                let mime = media_mime_from_ext(&ext);
                files.push(OpenMediaFileEntry {
                    name,
                    mime_type: mime.to_string(),
                    data_url: format!("data:{mime};base64,{}", BASE64.encode(&bytes)),
                });
            }
            Err(_) => skipped.push(name),
        }
    }

    if files.is_empty() && !skipped.is_empty() {
        return Ok(OpenMediaFilesResult {
            canceled: false,
            files: Some(vec![]),
            skipped: Some(skipped),
            error: Some("Seçilen dosyalar okunamadı veya 50 MB sınırını aşıyor.".to_string()),
        });
    }

    Ok(OpenMediaFilesResult {
        canceled: false,
        files: Some(files),
        skipped: if skipped.is_empty() { None } else { Some(skipped) },
        error: None,
    })
}

#[tauri::command]
async fn save_file(
    app: AppHandle,
    shared: State<'_, SharedState>,
    payload: SaveFilePayload,
) -> Result<SaveFileResult, String> {
    let shared_arc = Arc::clone(&shared);
    if !try_begin_dialog_state(&app, &shared_arc) {
        return Ok(SaveFileResult {
            canceled: true,
            file_path: None,
            error: None,
        });
    }

    let app_for_dialog = app.clone();
    let default_name = payload.default_file_name.clone();
    let filters = payload.filters;

    let save_result = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app_for_dialog
            .dialog()
            .file()
            .set_title("SnowScreen — Kaydet")
            .set_file_name(&default_name);
        for filter in &filters {
            let exts: Vec<&str> = filter.extensions.iter().map(|s| s.as_str()).collect();
            builder = builder.add_filter(&filter.name, &exts);
        }
        builder.blocking_save_file()
    })
    .await
    .map_err(|e| format!("Kaydetme iletişim kutusu hatası: {e}"));

    end_dialog_state(&app, &shared_arc);

    let Some(file_path) = (match save_result {
        Ok(opt) => opt,
        Err(err) => {
            return Ok(SaveFileResult {
                canceled: false,
                file_path: None,
                error: Some(err),
            })
        }
    }) else {
        return Ok(SaveFileResult {
            canceled: true,
            file_path: None,
            error: None,
        });
    };

    let Ok(path_buf) = file_path.into_path() else {
        return Ok(SaveFileResult {
            canceled: false,
            file_path: None,
            error: Some("Dosya yolu çözümlenemedi.".to_string()),
        });
    };

    let write_res = if payload.encoding == "base64-data-url" {
        let stripped = payload
            .content
            .split_once(',')
            .map(|(_, data)| data)
            .unwrap_or(&payload.content);
        match BASE64.decode(stripped.trim()) {
            Ok(bytes) => fs::write(&path_buf, bytes).map_err(|e| e.to_string()),
            Err(e) => Err(format!("Base64 çözülemedi: {e}")),
        }
    } else {
        fs::write(&path_buf, payload.content.as_bytes()).map_err(|e| e.to_string())
    };

    match write_res {
        Ok(()) => Ok(SaveFileResult {
            canceled: false,
            file_path: Some(path_buf.to_string_lossy().to_string()),
            error: None,
        }),
        Err(err) => Ok(SaveFileResult {
            canceled: false,
            file_path: None,
            error: Some(err),
        }),
    }
}

#[tauri::command]
async fn open_project(app: AppHandle, shared: State<'_, SharedState>) -> Result<OpenProjectResult, String> {
    let shared_arc = Arc::clone(&shared);
    if !try_begin_dialog_state(&app, &shared_arc) {
        return Ok(OpenProjectResult {
            canceled: true,
            file_path: None,
            content: None,
            error: None,
        });
    }

    let app_for_dialog = app.clone();
    let pick_result = tauri::async_runtime::spawn_blocking(move || {
        app_for_dialog
            .dialog()
            .file()
            .set_title("SnowScreen — Proje Aç (.snow)")
            .add_filter("SnowScreen Projesi", &["snow", "json"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| format!("Proje seçici hatası: {e}"));

    end_dialog_state(&app, &shared_arc);

    let Some(file_path) = (match pick_result {
        Ok(opt) => opt,
        Err(err) => {
            return Ok(OpenProjectResult {
                canceled: false,
                file_path: None,
                content: None,
                error: Some(err),
            })
        }
    }) else {
        return Ok(OpenProjectResult {
            canceled: true,
            file_path: None,
            content: None,
            error: None,
        });
    };

    let Ok(path_buf) = file_path.into_path() else {
        return Ok(OpenProjectResult {
            canceled: false,
            file_path: None,
            content: None,
            error: Some("Dosya yolu çözümlenemedi.".to_string()),
        });
    };

    let size_ok = fs::metadata(&path_buf)
        .map(|m| m.len() <= MAX_PROJECT_FILE_BYTES)
        .unwrap_or(false);
    if !size_ok {
        return Ok(OpenProjectResult {
            canceled: false,
            file_path: None,
            content: None,
            error: Some("Proje dosyası okunamadı veya 100 MB sınırını aşıyor.".to_string()),
        });
    }

    match fs::read_to_string(&path_buf) {
        Ok(content) => Ok(OpenProjectResult {
            canceled: false,
            file_path: Some(path_buf.to_string_lossy().to_string()),
            content: Some(content),
            error: None,
        }),
        Err(err) => Ok(OpenProjectResult {
            canceled: false,
            file_path: None,
            content: None,
            error: Some(err.to_string()),
        }),
    }
}

#[tauri::command]
async fn capture_desktop(app: AppHandle, shared: State<'_, SharedState>) -> Result<CaptureDesktopResult, String> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(CaptureDesktopResult {
            ok: false,
            data_url: None,
            width: None,
            height: None,
            error: Some("Pencere bulunamadı.".to_string()),
        });
    };

    let (was_visible, monitor_idx) = {
        let mut st = shared.lock().unwrap();
        st.is_capturing = true;
        (st.is_overlay_visible, st.active_monitor_index)
    };
    let (x, y, width, height, _idx) = get_active_monitor_rect(&window, monitor_idx);

    if was_visible {
        let _ = window.hide();
    }

    let capture = tauri::async_runtime::spawn_blocking(move || {
        if was_visible {
            thread::sleep(Duration::from_millis(CAPTURE_HIDE_DELAY_MS));
        }
        win32::capture_screen_rect_png_base64(x, y, width as i32, height as i32)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|res| res);

    let (should_restore, is_click_through) = {
        let mut st = shared.lock().unwrap();
        st.is_capturing = false;
        st.last_applied_ignore = None;
        if was_visible && st.is_overlay_visible && !st.is_click_through {
            st.last_draw_mode_at = Instant::now();
        }
        (was_visible && st.is_overlay_visible, st.is_click_through)
    };

    if should_restore {
        let _ = window.show();
        set_topmost(&window, true);
        if is_click_through {
            sync_mouse_events(&app, &shared);
        } else {
            apply_ignore_if_changed(&window, &shared, false);
            let _ = window.set_focus();
        }
    }

    match capture {
        Ok(data_url) => Ok(CaptureDesktopResult {
            ok: true,
            data_url: Some(data_url),
            width: Some(width),
            height: Some(height),
            error: None,
        }),
        Err(err) => Ok(CaptureDesktopResult {
            ok: false,
            data_url: None,
            width: None,
            height: None,
            error: Some(err),
        }),
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shared: SharedState = Arc::new(Mutex::new(OverlayState::default()));
    let shared_for_single = Arc::clone(&shared);
    let shared_for_shortcut = Arc::clone(&shared);
    let shared_for_setup = Arc::clone(&shared);

    let sc_draw = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyD);
    let sc_hide = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyH);
    let sc_clear = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Backspace);

    tauri::Builder::default()
        .manage(Arc::clone(&shared))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(move |app, _argv, _cwd| {
            let is_hidden = !shared_for_single.lock().unwrap().is_overlay_visible;
            if is_hidden {
                toggle_overlay_visibility(app, &shared_for_single);
            } else {
                shared_for_single.lock().unwrap().last_applied_ignore = None;
                sync_mouse_events(app, &shared_for_single);
            }
            let _ = app.emit("second-instance-ping", ());
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if shortcut == &sc_draw {
                        let is_hidden = !shared_for_shortcut.lock().unwrap().is_overlay_visible;
                        if is_hidden {
                            toggle_overlay_visibility(app, &shared_for_shortcut);
                            set_click_through_mode(app, &shared_for_shortcut, false);
                        } else {
                            let cur = shared_for_shortcut.lock().unwrap().is_click_through;
                            set_click_through_mode(app, &shared_for_shortcut, !cur);
                        }
                    } else if shortcut == &sc_hide {
                        toggle_overlay_visibility(app, &shared_for_shortcut);
                    } else if shortcut == &sc_clear {
                        if shared_for_shortcut.lock().unwrap().is_overlay_visible {
                            let _ = app.emit("global-clear-canvas", ());
                        }
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let handle = app.handle().clone();

            // Register global shortcuts (ignore failures gracefully if another app owns one)
            let _ = app.global_shortcut().register(sc_draw);
            let _ = app.global_shortcut().register(sc_hide);
            let _ = app.global_shortcut().register(sc_clear);

            // Build System Tray
            let tray_rgba = tray_icon::create_snowflake_rgba(false);
            let shared_for_menu = Arc::clone(&shared_for_setup);
            let shared_for_tray = Arc::clone(&shared_for_setup);
            TrayIconBuilder::with_id(TRAY_ID)
                .icon(Image::new_owned(tray_rgba, 32, 32))
                .tooltip("SnowScreen — Geçiş Modu")
                .on_menu_event(move |app_handle, event| {
                    let id = event.id().as_ref();
                    if id == "toggle-visibility" {
                        toggle_overlay_visibility(app_handle, &shared_for_menu);
                    } else if id == "toggle-mode" {
                        let is_hidden = !shared_for_menu.lock().unwrap().is_overlay_visible;
                        if is_hidden {
                            toggle_overlay_visibility(app_handle, &shared_for_menu);
                            set_click_through_mode(app_handle, &shared_for_menu, false);
                        } else {
                            let cur = shared_for_menu.lock().unwrap().is_click_through;
                            set_click_through_mode(app_handle, &shared_for_menu, !cur);
                        }
                    } else if id == "clear-canvas" {
                        let _ = app_handle.emit("global-clear-canvas", ());
                    } else if id == "quit" {
                        app_handle.exit(0);
                    } else if let Some(idx_str) = id.strip_prefix("monitor:") {
                        if let Ok(idx) = idx_str.parse::<usize>() {
                            {
                                let mut st = shared_for_menu.lock().unwrap();
                                st.active_monitor_index = idx;
                                st.last_applied_ignore = None;
                            }
                            if let Some(window) = app_handle.get_webview_window("main") {
                                apply_monitor_bounds(&window, idx);
                            }
                            sync_mouse_events(app_handle, &shared_for_menu);
                            rebuild_tray_menu(app_handle, &shared_for_menu);
                        }
                    }
                })
                .on_tray_icon_event(move |tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_overlay_visibility(tray.app_handle(), &shared_for_tray);
                    }
                })
                .build(app)?;

            rebuild_tray_menu(&handle, &shared_for_setup);

            // Auto-release Drawing Mode on OS blur via background thread (avoids Win32 setup/event deadlock)
            if let Some(window) = app.get_webview_window("main") {
                let app_blur = handle.clone();
                let shared_blur = Arc::clone(&shared_for_setup);
                window.on_window_event(move |event| {
                    if let WindowEvent::Focused(false) = event {
                        let should_release = {
                            let st = shared_blur.lock().unwrap();
                            !st.is_click_through
                                && !st.is_dialog_open
                                && !st.is_capturing
                                && st.is_overlay_visible
                                && st.last_draw_mode_at.elapsed().as_millis() > BLUR_RELEASE_GRACE_MS
                        };
                        if should_release {
                            let a = app_blur.clone();
                            let s = Arc::clone(&shared_blur);
                            thread::spawn(move || {
                                set_click_through_mode(&a, &s, true);
                            });
                        }
                    }
                });
            }

            // Fallback reveal timer in case frontend mount is slow
            let app_reveal = handle.clone();
            let shared_reveal = Arc::clone(&shared_for_setup);
            thread::spawn(move || {
                thread::sleep(Duration::from_millis(1200));
                reveal_window_impl(&app_reveal, &shared_reveal);
            });

            // Start 16-20ms click-through, drag-hold, spotlight & double-click monitor thread
            spawn_hit_test_thread(handle, shared_for_setup);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_initial_state,
            reveal_window,
            set_click_through,
            toggle_click_through,
            toggle_visibility,
            set_ui_rects,
            set_media_rects,
            set_ui_interaction_lock,
            ping_pointer_check,
            set_spotlight_tracking,
            open_media_files,
            save_file,
            open_project,
            capture_desktop,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("SnowScreen Tauri başlatma hatası");
}
