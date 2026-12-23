mod db;

use db::{AppDb, CreateLineupInput, Lineup, LineupListResponse, LineupQueryParams, UpdateLineupInput};
use serde::Serialize;
use std::fs;
use std::path::Path;
use tauri::ipc::{InvokeBody, Request};
use tauri::{Emitter, Manager, State};
use uuid::Uuid;

const MAX_VIDEO_BYTES: usize = 100 * 1024 * 1024;
const MAX_IMAGE_BYTES: usize = 5 * 1024 * 1024;
const ALLOWED_VIDEO_EXTS: &[&str] = &[".mp4", ".webm", ".mov"];
const ALLOWED_IMAGE_EXTS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp"];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
    local_clips_dir: String,
    db_path: String,
    shortcut: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BootstrapResponse {
    config: AppConfig,
    initial_data: LineupListResponse,
}

#[tauri::command]
fn get_app_config(db: State<'_, AppDb>) -> Result<AppConfig, String> {
    let shortcut = db.get_global_shortcut()?;
    Ok(AppConfig {
        local_clips_dir: db.clips_dir.to_string_lossy().into_owned(),
        db_path: db.db_path.to_string_lossy().into_owned(),
        shortcut,
    })
}

#[tauri::command]
fn bootstrap_app(
    db: State<'_, AppDb>,
    params: LineupQueryParams,
) -> Result<BootstrapResponse, String> {
    let shortcut = db.get_global_shortcut()?;
    let initial_data = db.query_lineups(params)?;
    Ok(BootstrapResponse {
        config: AppConfig {
            local_clips_dir: db.clips_dir.to_string_lossy().into_owned(),
            db_path: db.db_path.to_string_lossy().into_owned(),
            shortcut,
        },
        initial_data,
    })
}

#[cfg(desktop)]
fn register_shortcut_str(app: &tauri::AppHandle, raw: &str) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

    let parsed = raw
        .parse::<Shortcut>()
        .map_err(|e| format!("Invalid hotkey \"{raw}\": {e}"))?;
    app.global_shortcut()
        .register(parsed)
        .map_err(|e| format!("Could not register hotkey \"{raw}\": {e}"))
}

#[tauri::command]
fn set_global_shortcut(
    app: tauri::AppHandle,
    db: State<'_, AppDb>,
    shortcut: Option<String>,
) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_global_shortcut::GlobalShortcutExt;

        let cleaned = shortcut
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        if let Some(ref next) = cleaned {
            // Validate syntax before unregistering the active hotkey
            let _ = next
                .parse::<tauri_plugin_global_shortcut::Shortcut>()
                .map_err(|e| format!("Invalid hotkey \"{next}\": {e}"))?;
        }

        let previous = db.get_global_shortcut().ok().flatten();
        let _ = app.global_shortcut().unregister_all();

        if let Some(ref next) = cleaned {
            if let Err(err) = register_shortcut_str(&app, next) {
                if let Some(ref prev) = previous {
                    let _ = register_shortcut_str(&app, prev);
                }
                return Err(err);
            }
        }

        db.set_global_shortcut(cleaned.as_deref())?;
        Ok(cleaned)
    }

    #[cfg(not(desktop))]
    {
        let _ = (app, db, shortcut);
        Err("Global shortcuts are only supported on desktop.".to_string())
    }
}

#[tauri::command]
fn set_shortcut_paused(
    app: tauri::AppHandle,
    db: State<'_, AppDb>,
    paused: bool,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_global_shortcut::GlobalShortcutExt;

        if paused {
            let _ = app.global_shortcut().unregister_all();
        } else {
            let _ = app.global_shortcut().unregister_all();
            if let Some(saved) = db.get_global_shortcut()? {
                let _ = register_shortcut_str(&app, &saved);
            }
        }
        Ok(())
    }

    #[cfg(not(desktop))]
    {
        let _ = (app, db, paused);
        Ok(())
    }
}

#[cfg(windows)]
fn set_webview_memory_low(win: &tauri::WebviewWindow, low: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::Interface;

    let level = if low {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
    } else {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
    };

    let _ = win.with_webview(move |wv| unsafe {
        if let Ok(core) = wv.controller().CoreWebView2() {
            if let Ok(core19) = core.cast::<ICoreWebView2_19>() {
                let _ = core19.SetMemoryUsageTargetLevel(level);
            }
        }
    });
}

#[cfg(windows)]
fn suspend_webview(win: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
    use webview2_com::TrySuspendCompletedHandler;
    use windows_core::Interface;

    set_webview_memory_low(win, true);
    let _ = win.with_webview(|wv| unsafe {
        let controller = wv.controller();
        let _ = controller.SetIsVisible(false);
        if let Ok(core) = controller.CoreWebView2() {
            if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                let handler = TrySuspendCompletedHandler::create(Box::new(|_, _| Ok(())));
                let _ = core3.TrySuspend(&handler);
            }
        }
    });
}

#[cfg(windows)]
fn resume_webview(win: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
    use windows_core::Interface;

    let _ = win.with_webview(|wv| unsafe {
        let controller = wv.controller();
        let _ = controller.SetIsVisible(true);
        if let Ok(core) = controller.CoreWebView2() {
            if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                let _ = core3.Resume();
            }
        }
    });
    set_webview_memory_low(win, false);
}

#[cfg(not(windows))]
fn set_webview_memory_low(_win: &tauri::WebviewWindow, _low: bool) {}

#[cfg(not(windows))]
fn suspend_webview(_win: &tauri::WebviewWindow) {}

#[cfg(not(windows))]
fn resume_webview(_win: &tauri::WebviewWindow) {}

#[tauri::command]
fn query_lineups(
    db: State<'_, AppDb>,
    params: LineupQueryParams,
) -> Result<LineupListResponse, String> {
    db.query_lineups(params)
}

#[tauri::command]
fn create_lineup(db: State<'_, AppDb>, input: CreateLineupInput) -> Result<Lineup, String> {
    db.create_lineup(input)
}

#[tauri::command]
fn update_lineup(
    db: State<'_, AppDb>,
    id: i64,
    patch: UpdateLineupInput,
) -> Result<Lineup, String> {
    db.update_lineup(id, patch)
}

#[tauri::command]
fn delete_lineup(db: State<'_, AppDb>, id: i64) -> Result<(), String> {
    db.delete_lineup(id)
}

fn percent_decode_header(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((h << 4) | l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

#[tauri::command]
fn save_local_media(db: State<'_, AppDb>, request: Request<'_>) -> Result<String, String> {
    let headers = request.headers();
    let kind = headers
        .get("x-kind")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("clip")
        .trim()
        .to_ascii_lowercase();

    let (allowed_exts, max_bytes) = match kind.as_str() {
        "clip" => (ALLOWED_VIDEO_EXTS, MAX_VIDEO_BYTES),
        "poster" => (ALLOWED_IMAGE_EXTS, MAX_IMAGE_BYTES),
        _ => return Err("Upload kind must be \"clip\" or \"poster\".".to_string()),
    };

    let raw_filename = headers
        .get("x-filename")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode_header)
        .unwrap_or_default();

    let ext = Path::new(&raw_filename)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e.to_ascii_lowercase()))
        .unwrap_or_else(|| allowed_exts[0].to_string());

    if !allowed_exts.contains(&ext.as_str()) {
        return Err(format!(
            "Unsupported file type \"{ext}\". Allowed: {}",
            allowed_exts.join(", ")
        ));
    }

    let bytes = match request.body() {
        InvokeBody::Raw(b) => b,
        InvokeBody::Json(_) => return Err("Expected raw binary payload.".to_string()),
    };

    if bytes.is_empty() {
        return Err("Uploaded file is empty.".to_string());
    }
    if bytes.len() > max_bytes {
        let mb = max_bytes / (1024 * 1024);
        return Err(format!("File exceeds maximum allowed size of {mb} MB."));
    }

    fs::create_dir_all(&db.clips_dir)
        .map_err(|e| format!("Failed to prepare local clips directory: {e}"))?;

    let key = format!("{}{ext}", Uuid::new_v4());
    let dest = db.clips_dir.join(&key);
    fs::write(&dest, bytes).map_err(|e| format!("Failed to save local media file: {e}"))?;

    Ok(format!("local:{key}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Focused(focused) = event {
                if let Some(wv) = window.app_handle().get_webview_window(window.label()) {
                    set_webview_memory_low(&wv, !focused);
                }
            }
        })
        .setup(|app| {
            let db = AppDb::init(app.handle()).map_err(|e| {
                std::io::Error::new(std::io::ErrorKind::Other, e)
            })?;
            app.manage(db);

            #[cfg(desktop)]
            {
                use tauri_plugin_global_shortcut::ShortcutState;

                let plugin = tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(|app_handle, _shortcut, event| {
                        if event.state == ShortcutState::Pressed {
                            if let Some(win) = app_handle.get_webview_window("main") {
                                let visible = win.is_visible().unwrap_or(false);
                                let focused = win.is_focused().unwrap_or(false);
                                if visible && focused {
                                    let _ = win.emit("window-hidden", ());
                                    let _ = win.hide();
                                    suspend_webview(&win);
                                } else {
                                    resume_webview(&win);
                                    let _ = win.unminimize();
                                    let _ = win.show();
                                    let _ = win.set_focus();
                                    let _ = win.emit("focus-search", ());
                                }
                            }
                        }
                    })
                    .build();

                if let Err(err) = app.handle().plugin(plugin) {
                    eprintln!("Warning: failed to initialize global shortcut plugin: {err}");
                } else if let Ok(Some(saved)) = app.state::<AppDb>().get_global_shortcut() {
                    if let Err(err) = register_shortcut_str(app.handle(), &saved) {
                        eprintln!("Warning: failed to register global shortcut {saved}: {err}");
                    }
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_config,
            bootstrap_app,
            query_lineups,
            create_lineup,
            update_lineup,
            delete_lineup,
            save_local_media,
            set_global_shortcut,
            set_shortcut_paused,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CS2 Lineups desktop application");
}
