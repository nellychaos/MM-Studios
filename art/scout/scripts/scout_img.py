"""Image helpers on top of bpy.data.images and numpy (Blender has no PIL)."""
import os
import bpy
import numpy as np


def load(path):
    """RGBA float array, top row first."""
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, img.channels)
    bpy.data.images.remove(img)
    if a.shape[2] == 3:
        a = np.concatenate([a, np.ones((h, w, 1), np.float32)], 2)
    return a[::-1].copy()


def save(arr, path):
    h, w = arr.shape[:2]
    if arr.shape[2] == 3:
        arr = np.concatenate([arr, np.ones((h, w, 1), np.float32)], 2)
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    img.pixels[:] = np.clip(arr[::-1], 0, 1).astype(np.float32).ravel()
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], np.float32)


def over(fg, bg_rgb):
    """Alpha-over a straight-alpha RGBA render onto a flat colour (sRGB values)."""
    a = fg[..., 3:4]
    rgb = fg[..., :3] * a + bg_rgb[None, None, :] * (1 - a)
    return np.concatenate([rgb, np.ones_like(a)], 2)


def canvas(h, w, rgb):
    c = np.ones((h, w, 4), np.float32)
    c[..., :3] = rgb
    return c


def paste(dst, src, y, x):
    h, w = src.shape[:2]
    a = src[..., 3:4]
    dst[y:y + h, x:x + w, :3] = src[..., :3] * a + dst[y:y + h, x:x + w, :3] * (1 - a)


def resize_nearest(arr, h, w):
    ys = (np.arange(h) * arr.shape[0] / h).astype(int)
    xs = (np.arange(w) * arr.shape[1] / w).astype(int)
    return arr[ys][:, xs]


def resize_area(arr, h, w):
    """Box downsample (for the small-size readability test)."""
    H, W = arr.shape[:2]
    out = np.zeros((h, w, arr.shape[2]), np.float32)
    ys = np.linspace(0, H, h + 1).astype(int)
    xs = np.linspace(0, W, w + 1).astype(int)
    for i in range(h):
        for j in range(w):
            out[i, j] = arr[ys[i]:max(ys[i + 1], ys[i] + 1), xs[j]:max(xs[j + 1], xs[j] + 1)].mean((0, 1))
    return out


def crop_to_alpha(arr, pad=10):
    m = arr[..., 3] > 0.01
    ys, xs = np.where(m)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, arr.shape[0])
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, arr.shape[1])
    return arr[y0:y1, x0:x1]
