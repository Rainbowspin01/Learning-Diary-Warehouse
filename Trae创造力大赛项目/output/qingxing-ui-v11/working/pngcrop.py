"""Minimal PNG crop (8-bit RGB/RGBA, non-interlaced) without external deps."""
import struct
import sys
import zlib


def paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def read_png(path):
    data = open(path, 'rb').read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a png'
    pos = 8
    idat = b''
    w = h = depth = ctype = None
    while pos < len(data):
        (length,) = struct.unpack('>I', data[pos:pos + 4])
        ctype_name = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        if ctype_name == b'IHDR':
            w, h, depth, ctype, comp, filt, inter = struct.unpack('>IIBBBBB', chunk)
            assert depth == 8, 'only 8-bit supported'
            assert inter == 0, 'interlaced not supported'
        elif ctype_name == b'IDAT':
            idat += chunk
        elif ctype_name == b'IEND':
            break
        pos += 12 + length
    bpp = 3 if ctype == 2 else 4
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(stride * h)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ft = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                upleft = prev[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + paeth(left, prev[i], upleft)) & 0xFF
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return w, h, bpp, out


def write_png(path, w, h, bpp, pixels):
    def chunk(tag, payload):
        return (struct.pack('>I', len(payload)) + tag + payload +
                struct.pack('>I', zlib.crc32(tag + payload) & 0xFFFFFFFF))

    ctype = 2 if bpp == 3 else 6
    ihdr = struct.pack('>IIBBBBB', w, h, 8, ctype, 0, 0, 0)
    stride = w * bpp
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw += pixels[y * stride:(y + 1) * stride]
    body = zlib.compress(bytes(raw), 9)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', body))
        f.write(chunk(b'IEND', b''))


def crop(src, dst, x, y, cw, ch):
    w, h, bpp, px = read_png(src)
    x = max(0, min(x, w - 1))
    y = max(0, min(y, h - 1))
    cw = min(cw, w - x)
    ch = min(ch, h - y)
    stride = w * bpp
    out = bytearray(cw * ch * bpp)
    for row in range(ch):
        s = (y + row) * stride + x * bpp
        out[row * cw * bpp:(row + 1) * cw * bpp] = px[s:s + cw * bpp]
    write_png(dst, cw, ch, bpp, out)
    return cw, ch


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) >= 6:
        print(crop(a[0], a[1], int(a[2]), int(a[3]), int(a[4]), int(a[5])))
    else:
        w, h, bpp, _ = read_png(a[0])
        print('size', w, h, 'bpp', bpp)
