fn draw_segment(
    rgba: &mut [u8],
    size: usize,
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    thickness: f32,
    color: [u8; 4],
) {
    let min_x = (x0.min(x1) - thickness - 2.0).floor().max(0.0) as usize;
    let max_x = ((x0.max(x1) + thickness + 2.0).ceil() as usize).min(size - 1);
    let min_y = (y0.min(y1) - thickness - 2.0).floor().max(0.0) as usize;
    let max_y = ((y0.max(y1) + thickness + 2.0).ceil() as usize).min(size - 1);

    let dx = x1 - x0;
    let dy = y1 - y0;
    let len_sq = dx * dx + dy * dy;

    for py in min_y..=max_y {
        for px in min_x..=max_x {
            let cx = px as f32 + 0.5;
            let cy = py as f32 + 0.5;
            let t = if len_sq == 0.0 {
                0.0
            } else {
                (((cx - x0) * dx + (cy - y0) * dy) / len_sq).clamp(0.0, 1.0)
            };
            let dist = (cx - (x0 + t * dx)).hypot(cy - (y0 + t * dy));
            let coverage = (thickness * 0.5 + 0.7 - dist).clamp(0.0, 1.0);
            if coverage <= 0.0 {
                continue;
            }

            let idx = (py * size + px) * 4;
            let src_a = (color[3] as f32 / 255.0) * coverage;
            let dst_a = rgba[idx + 3] as f32 / 255.0;
            let out_a = src_a + dst_a * (1.0 - src_a);
            if out_a > 0.0 {
                for c in 0..3 {
                    rgba[idx + c] = ((color[c] as f32 * src_a
                        + rgba[idx + c] as f32 * dst_a * (1.0 - src_a))
                        / out_a)
                        .round() as u8;
                }
                rgba[idx + 3] = (out_a * 255.0).round() as u8;
            }
        }
    }
}

/// Generates a crisp 32x32 RGBA crystalline snowflake tray icon.
pub fn create_snowflake_rgba(active: bool) -> Vec<u8> {
    let size: usize = 32;
    let mut rgba = vec![0u8; size * size * 4];
    let cx = size as f32 / 2.0;
    let cy = size as f32 / 2.0;
    let bg_r = 14.0f32;

    for py in 0..size {
        for px in 0..size {
            let dist = (px as f32 + 0.5 - cx).hypot(py as f32 + 0.5 - cy);
            let alpha = (bg_r + 0.6 - dist).clamp(0.0, 1.0);
            if alpha > 0.0 {
                let idx = (py * size + px) * 4;
                rgba[idx] = if active { 14 } else { 51 };
                rgba[idx + 1] = if active { 116 } else { 65 };
                rgba[idx + 2] = if active { 184 } else { 85 };
                rgba[idx + 3] = (alpha * 230.0).round() as u8;
            }
        }
    }

    let crystal: [u8; 4] = if active {
        [240, 249, 255, 255]
    } else {
        [186, 230, 253, 220]
    };

    let arm_len = 10.5f32;
    let branch_base = 6.2f32;
    let branch_len = 3.6f32;

    for i in 0..6 {
        let angle = (i as f32 * std::f32::consts::PI) / 3.0 - std::f32::consts::FRAC_PI_2;
        let cos = angle.cos();
        let sin = angle.sin();

        draw_segment(
            &mut rgba,
            size,
            cx,
            cy,
            cx + cos * arm_len,
            cy + sin * arm_len,
            1.9,
            crystal,
        );

        let bx = cx + cos * branch_base;
        let by = cy + sin * branch_base;
        for offset in [-0.62f32, 0.62f32] {
            let ba = angle + offset;
            draw_segment(
                &mut rgba,
                size,
                bx,
                by,
                bx + ba.cos() * branch_len,
                by + ba.sin() * branch_len,
                1.45,
                crystal,
            );
        }
    }

    rgba
}
