# -*- coding: utf-8 -*-
"""批量截图：本地服务 + iframe 固定 390x844 视口 + 裁剪。"""
import os
import subprocess
import sys
import time
from urllib.parse import urlencode

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pngcrop  # noqa: E402

CHROME = r"C:\Users\Rainbow\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe"
BASE = "http://127.0.0.1:8899/output/qingxing-ui-v11/working/frame.html"
OUT = r"D:\studying\Trae创造力大赛项目\output\qingxing-ui-v11\baseline"
DSF = 3
W, H = 390, 844

SHOTS = [
    ("home", {"hash": "#/home"}),
    ("task", {"hash": "#/task/online-checkin"}),
    ("source", {"hash": "#/task/online-checkin", "expand": "1", "anchor": ".source-panel"}),
    ("clarify", {"hash": "#/home", "q": "无障碍"}),
    ("fallback", {"hash": "#/home", "q": "交换生怎么申请"}),
    ("settings", {"hash": "#/settings"}),
    ("home-hc", {"hash": "#/home", "contrast": "high"}),
]


def shot(name, params):
    url = BASE + "?" + urlencode(params)
    raw = os.path.join(OUT, "raw-%s.png" % name)
    if os.path.exists(raw):
        os.remove(raw)
    cmd = [
        CHROME, "--headless=new", "--no-sandbox", "--disable-gpu",
        "--hide-scrollbars", "--force-device-scale-factor=%d" % DSF,
        "--window-size=520,900", "--virtual-time-budget=6000",
        "--screenshot=" + raw, url,
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    if not os.path.exists(raw):
        print("FAIL  %s (no file)" % name)
        return
    dst = os.path.join(OUT, name + ".png")
    size = pngcrop.crop(raw, dst, 0, 0, W * DSF, H * DSF)
    print("ok    %-9s %s  %s" % (name, size, dst))


if __name__ == "__main__":
    for name, params in SHOTS:
        shot(name, params)
        time.sleep(0.3)
