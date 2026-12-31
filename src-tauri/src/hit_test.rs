use serde::{Deserialize, Serialize};

pub const UI_HIT_PAD_DIP: f64 = 2.0;
pub const DOUBLE_CLICK_MAX_MS: u64 = 450;
pub const DOUBLE_CLICK_MAX_DIST_DIP: f64 = 14.0;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UiRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MediaRect {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

pub fn sanitize_ui_rects(rects: Vec<UiRect>) -> Vec<UiRect> {
    rects
        .into_iter()
        .filter(|r| {
            r.x.is_finite()
                && r.y.is_finite()
                && r.width.is_finite()
                && r.height.is_finite()
                && r.width > 0.0
                && r.height > 0.0
        })
        .collect()
}

pub fn sanitize_media_rects(rects: Vec<MediaRect>) -> Vec<MediaRect> {
    rects
        .into_iter()
        .filter(|r| {
            !r.id.is_empty()
                && r.x.is_finite()
                && r.y.is_finite()
                && r.width.is_finite()
                && r.height.is_finite()
                && r.width > 0.0
                && r.height > 0.0
        })
        .collect()
}

pub fn physical_to_logical_local(
    cursor_x: i32,
    cursor_y: i32,
    win_x: i32,
    win_y: i32,
    scale_factor: f64,
) -> (f64, f64) {
    let scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };
    (
        (cursor_x - win_x) as f64 / scale,
        (cursor_y - win_y) as f64 / scale,
    )
}

pub fn point_in_ui_rects(local_x: f64, local_y: f64, rects: &[UiRect], pad: f64) -> bool {
    rects.iter().any(|r| {
        local_x >= r.x - pad
            && local_x <= r.x + r.width + pad
            && local_y >= r.y - pad
            && local_y <= r.y + r.height + pad
    })
}

/// Returns the topmost (last rendered) media item containing the given logical point.
pub fn topmost_media_at(local_x: f64, local_y: f64, rects: &[MediaRect]) -> Option<String> {
    rects
        .iter()
        .rev()
        .find(|r| {
            local_x >= r.x
                && local_x <= r.x + r.width
                && local_y >= r.y
                && local_y <= r.y + r.height
        })
        .map(|r| r.id.clone())
}

#[derive(Debug, Default)]
pub struct DoubleClickTracker {
    prev_down: bool,
    last_click_ms: u64,
    last_x: f64,
    last_y: f64,
    last_media_id: Option<String>,
}

impl DoubleClickTracker {
    pub fn reset(&mut self) {
        self.last_click_ms = 0;
        self.last_media_id = None;
    }

    /// Processes a polled left-button state and returns `Some(media_id)` when a
    /// double-click rising edge occurs on the same media item within 450ms and 14 DIPs.
    pub fn update(
        &mut self,
        is_down: bool,
        x: f64,
        y: f64,
        now_ms: u64,
        media_id: Option<&str>,
    ) -> Option<String> {
        let rising_edge = is_down && !self.prev_down;
        self.prev_down = is_down;

        if !rising_edge {
            return None;
        }

        let Some(id) = media_id else {
            self.reset();
            return None;
        };

        if let Some(prev_id) = self.last_media_id.as_deref() {
            let dt = now_ms.saturating_sub(self.last_click_ms);
            let dist = (x - self.last_x).hypot(y - self.last_y);
            if prev_id == id && dt <= DOUBLE_CLICK_MAX_MS && dist <= DOUBLE_CLICK_MAX_DIST_DIP {
                self.reset();
                return Some(id.to_string());
            }
        }

        self.last_click_ms = now_ms;
        self.last_x = x;
        self.last_y = y;
        self.last_media_id = Some(id.to_string());
        None
    }
}

/// Tracks native pointer holds that began over SnowScreen UI so drags (toolbar,
/// sliders, unlocked media) never drop when the cursor temporarily moves past a rect edge.
#[derive(Debug, Default)]
pub struct DragHoldTracker {
    prev_down: bool,
    holding: bool,
}

impl DragHoldTracker {
    pub fn reset(&mut self) {
        self.prev_down = false;
        self.holding = false;
    }

    pub fn is_holding(&self) -> bool {
        self.holding
    }

    /// Returns `(should_capture_pointer, outside_click_rising_edge, mouse_released_falling_edge)`.
    pub fn update(
        &mut self,
        over_ui_rect: bool,
        is_down: bool,
        external_lock: bool,
    ) -> (bool, bool, bool) {
        let rising_edge = is_down && !self.prev_down;
        let falling_edge = !is_down && self.prev_down;
        self.prev_down = is_down;

        if !is_down {
            self.holding = false;
        } else if over_ui_rect && (rising_edge || self.holding) {
            self.holding = true;
        } else if external_lock {
            self.holding = true;
        }

        let capture = over_ui_rect || self.holding || external_lock;
        let outside_click = rising_edge && !capture;
        (capture, outside_click, falling_edge)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ui_hit_test_respects_padding_and_sanitizes() {
        let raw = vec![
            UiRect { x: 16.0, y: 64.0, width: 54.0, height: 500.0 },
            UiRect { x: 0.0, y: 0.0, width: 0.0, height: 100.0 },
            UiRect { x: f64::NAN, y: 0.0, width: 50.0, height: 50.0 },
        ];
        let rects = sanitize_ui_rects(raw);
        assert_eq!(rects.len(), 1);
        assert!(point_in_ui_rects(14.0, 62.0, &rects, UI_HIT_PAD_DIP));
        assert!(!point_in_ui_rects(13.9, 62.0, &rects, UI_HIT_PAD_DIP));
        assert!(point_in_ui_rects(72.0, 566.0, &rects, UI_HIT_PAD_DIP));
        assert!(!point_in_ui_rects(300.0, 300.0, &rects, UI_HIT_PAD_DIP));
    }

    #[test]
    fn topmost_media_returns_last_overlapping_item() {
        let rects = sanitize_media_rects(vec![
            MediaRect { id: "back".into(), x: 10.0, y: 10.0, width: 200.0, height: 200.0 },
            MediaRect { id: "front".into(), x: 50.0, y: 50.0, width: 100.0, height: 100.0 },
            MediaRect { id: "".into(), x: 50.0, y: 50.0, width: 100.0, height: 100.0 },
        ]);
        assert_eq!(topmost_media_at(60.0, 60.0, &rects).as_deref(), Some("front"));
        assert_eq!(topmost_media_at(20.0, 20.0, &rects).as_deref(), Some("back"));
        assert_eq!(topmost_media_at(500.0, 500.0, &rects), None);
    }

    #[test]
    fn double_click_tracker_unlocks_on_fast_close_clicks_only() {
        let mut tracker = DoubleClickTracker::default();
        // Single click passes through without unlocking
        assert_eq!(tracker.update(true, 100.0, 100.0, 1000, Some("gif_1")), None);
        assert_eq!(tracker.update(true, 100.0, 100.0, 1050, Some("gif_1")), None); // held
        assert_eq!(tracker.update(false, 100.0, 100.0, 1080, Some("gif_1")), None);
        // Second click within 450ms & 14px unlocks
        assert_eq!(
            tracker.update(true, 108.0, 104.0, 1280, Some("gif_1")).as_deref(),
            Some("gif_1")
        );
        // Release + slow click should not trigger
        assert_eq!(tracker.update(false, 108.0, 104.0, 1300, Some("gif_1")), None);
        assert_eq!(tracker.update(true, 108.0, 104.0, 1400, Some("gif_1")), None);
        assert_eq!(tracker.update(false, 108.0, 104.0, 1420, Some("gif_1")), None);
        assert_eq!(tracker.update(true, 108.0, 104.0, 2100, Some("gif_1")), None); // too slow
        // Distant second click should not trigger
        assert_eq!(tracker.update(false, 108.0, 104.0, 2120, Some("gif_1")), None);
        assert_eq!(tracker.update(true, 140.0, 104.0, 2250, Some("gif_1")), None);
        // Clicking outside clears previous media id
        assert_eq!(tracker.update(false, 140.0, 104.0, 2270, None), None);
        assert_eq!(tracker.update(true, 140.0, 104.0, 2300, None), None);
        assert_eq!(tracker.update(false, 140.0, 104.0, 2320, Some("gif_1")), None);
        assert_eq!(tracker.update(true, 140.0, 104.0, 2400, Some("gif_1")), None);
    }

    #[test]
    fn mixed_dpi_physical_to_logical_conversion() {
        let (lx, ly) = physical_to_logical_local(2070, 150, 1920, 0, 1.5);
        assert!((lx - 100.0).abs() < 1e-6);
        assert!((ly - 100.0).abs() < 1e-6);
    }

    #[test]
    fn drag_hold_tracker_handles_background_and_ui_drags() {
        let mut tracker = DragHoldTracker::default();

        // 1. Background click does not capture and emits outside click once
        assert_eq!(tracker.update(false, true, false), (false, true, false));
        assert!(!tracker.is_holding());
        assert_eq!(tracker.update(false, true, false), (false, false, false));

        // 2. Dragging a background window across UI does NOT latch hold
        assert_eq!(tracker.update(true, true, false), (true, false, false));
        assert!(!tracker.is_holding());
        assert_eq!(tracker.update(false, true, false), (false, false, false));
        assert_eq!(tracker.update(false, false, false), (false, false, true));

        // 3. UI drag latches hold when starting over UI and leaving bounds
        assert_eq!(tracker.update(true, true, false), (true, false, false));
        assert!(tracker.is_holding());
        assert_eq!(tracker.update(false, true, false), (true, false, false));
        assert!(tracker.is_holding());
        assert_eq!(tracker.update(false, false, false), (false, false, true));
        assert!(!tracker.is_holding());

        // 4. External lock holds capture and clears on release falling edge
        assert_eq!(tracker.update(false, true, true), (true, false, false));
        assert!(tracker.is_holding());
        assert_eq!(tracker.update(false, false, true), (true, false, true));
        assert!(!tracker.is_holding());
        assert_eq!(tracker.update(false, false, false), (false, false, false));
    }
}
