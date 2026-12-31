#[cfg(target_os = "windows")]
mod imp {
    use base64::engine::general_purpose::STANDARD as BASE64;
    use base64::Engine;
    use std::ffi::c_void;
    use std::mem::size_of;
    use std::ptr::null_mut;

    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct BitmapInfoHeader {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct RgbQuad {
        rgb_blue: u8,
        rgb_green: u8,
        rgb_red: u8,
        rgb_reserved: u8,
    }

    #[repr(C)]
    struct BitmapInfo {
        bmi_header: BitmapInfoHeader,
        bmi_colors: [RgbQuad; 1],
    }

    const VK_LBUTTON: i32 = 0x01;
    const SRCCOPY: u32 = 0x00CC_0020;
    const CAPTUREBLT: u32 = 0x4000_0000;
    const BI_RGB: u32 = 0;
    const DIB_RGB_COLORS: u32 = 0;
    const HWND_TOPMOST: isize = -1;
    const HWND_NOTOPMOST: isize = -2;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;

    #[link(name = "user32")]
    extern "system" {
        fn GetCursorPos(lp_point: *mut Point) -> i32;
        fn GetAsyncKeyState(v_key: i32) -> i16;
        fn SetWindowPos(
            hwnd: isize,
            hwnd_insert_after: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
        fn GetDC(hwnd: isize) -> *mut c_void;
        fn ReleaseDC(hwnd: isize, hdc: *mut c_void) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(hdc: *mut c_void) -> *mut c_void;
        fn CreateCompatibleBitmap(hdc: *mut c_void, cx: i32, cy: i32) -> *mut c_void;
        fn SelectObject(hdc: *mut c_void, h: *mut c_void) -> *mut c_void;
        fn BitBlt(
            hdc: *mut c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            hdc_src: *mut c_void,
            x1: i32,
            y1: i32,
            rop: u32,
        ) -> i32;
        fn GetDIBits(
            hdc: *mut c_void,
            hbm: *mut c_void,
            start: u32,
            c_lines: u32,
            lpv_bits: *mut c_void,
            lpbmi: *mut BitmapInfo,
            usage: u32,
        ) -> i32;
        fn DeleteObject(ho: *mut c_void) -> i32;
        fn DeleteDC(hdc: *mut c_void) -> i32;
    }

    pub fn get_cursor_pos() -> Option<(i32, i32)> {
        let mut pt = Point { x: 0, y: 0 };
        let ok = unsafe { GetCursorPos(&mut pt) };
        if ok != 0 {
            Some((pt.x, pt.y))
        } else {
            None
        }
    }

    pub fn is_left_mouse_down() -> bool {
        let state = unsafe { GetAsyncKeyState(VK_LBUTTON) };
        (state as u16) & 0x8000 != 0
    }

    pub fn set_window_topmost(hwnd: isize, topmost: bool) {
        let insert_after = if topmost { HWND_TOPMOST } else { HWND_NOTOPMOST };
        unsafe {
            SetWindowPos(
                hwnd,
                insert_after,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }

    pub fn capture_screen_rect_png_base64(
        x: i32,
        y: i32,
        width: i32,
        height: i32,
    ) -> Result<String, String> {
        if width <= 0 || height <= 0 {
            return Err("Geçersiz ekran yakalama boyutu.".to_string());
        }

        let screen_dc = unsafe { GetDC(0) };
        if screen_dc.is_null() {
            return Err("Ekran DC alınamadı.".to_string());
        }

        let mem_dc = unsafe { CreateCompatibleDC(screen_dc) };
        if mem_dc.is_null() {
            unsafe { ReleaseDC(0, screen_dc) };
            return Err("Bellek DC oluşturulamadı.".to_string());
        }

        let bitmap = unsafe { CreateCompatibleBitmap(screen_dc, width, height) };
        if bitmap.is_null() {
            unsafe {
                DeleteDC(mem_dc);
                ReleaseDC(0, screen_dc);
            }
            return Err("Ekran görüntüsü bitmap oluşturulamadı.".to_string());
        }

        let old_obj = unsafe { SelectObject(mem_dc, bitmap) };
        let blt_ok = unsafe {
            BitBlt(
                mem_dc,
                0,
                0,
                width,
                height,
                screen_dc,
                x,
                y,
                SRCCOPY | CAPTUREBLT,
            )
        };

        let mut bmi = BitmapInfo {
            bmi_header: BitmapInfoHeader {
                bi_size: size_of::<BitmapInfoHeader>() as u32,
                bi_width: width,
                bi_height: -height, // negative => top-down DIB
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: BI_RGB,
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [RgbQuad {
                rgb_blue: 0,
                rgb_green: 0,
                rgb_red: 0,
                rgb_reserved: 0,
            }],
        };

        let pixel_bytes = (width as usize)
            .checked_mul(height as usize)
            .and_then(|v| v.checked_mul(4))
            .ok_or_else(|| "Ekran boyutu taşması.".to_string())?;
        let mut rgba = vec![0u8; pixel_bytes];

        let dib_lines = if blt_ok != 0 {
            unsafe {
                GetDIBits(
                    mem_dc,
                    bitmap,
                    0,
                    height as u32,
                    rgba.as_mut_ptr() as *mut c_void,
                    &mut bmi,
                    DIB_RGB_COLORS,
                )
            }
        } else {
            0
        };

        unsafe {
            if !old_obj.is_null() {
                SelectObject(mem_dc, old_obj);
            }
            DeleteObject(bitmap);
            DeleteDC(mem_dc);
            ReleaseDC(0, screen_dc);
            let _ = null_mut::<c_void>();
        }

        if blt_ok == 0 || dib_lines == 0 {
            return Err("Masaüstü görüntüsü okunamadı.".to_string());
        }

        // Convert BGRA -> RGBA with opaque alpha
        for px in rgba.chunks_exact_mut(4) {
            px.swap(0, 2);
            px[3] = 255;
        }

        let mut png_bytes = Vec::new();
        {
            let mut encoder = png::Encoder::new(&mut png_bytes, width as u32, height as u32);
            encoder.set_color(png::ColorType::Rgba);
            encoder.set_depth(png::BitDepth::Eight);
            let mut writer = encoder
                .write_header()
                .map_err(|e| format!("PNG başlık hatası: {e}"))?;
            writer
                .write_image_data(&rgba)
                .map_err(|e| format!("PNG yazma hatası: {e}"))?;
        }

        Ok(format!("data:image/png;base64,{}", BASE64.encode(&png_bytes)))
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub fn get_cursor_pos() -> Option<(i32, i32)> {
        None
    }

    pub fn is_left_mouse_down() -> bool {
        false
    }

    #[allow(dead_code)]
    pub fn set_window_topmost(_hwnd: isize, _topmost: bool) {}

    pub fn capture_screen_rect_png_base64(
        _x: i32,
        _y: i32,
        _width: i32,
        _height: i32,
    ) -> Result<String, String> {
        Err("Masaüstü ekran yakalama bu platformda desteklenmiyor.".to_string())
    }
}

pub use imp::{capture_screen_rect_png_base64, get_cursor_pos, is_left_mouse_down};
#[cfg(target_os = "windows")]
pub use imp::set_window_topmost;
