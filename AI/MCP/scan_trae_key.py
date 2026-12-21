# -*- coding: utf-8 -*-
"""从运行中的 Trae CN 进程内存中提取 SQLCipher 密钥，校验后写入掘金 Usage。

用法（建议管理员 PowerShell）：
    python scan_trae_key.py           # 查找并写入密钥文件
    python scan_trae_key.py --dry-run # 只查找校验，不写文件
"""

import argparse
import ctypes
import ctypes.wintypes as wt
import json
import os
import re
import sys
from pathlib import Path

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

PAGE_SIZE = 4096
RESERVE_SIZE = 80
SALT_SIZE = 16
READABLE_PROTECT = {0x02, 0x04, 0x08, 0x20, 0x40, 0x80}
HEX_RE = re.compile(rb"[0-9a-fA-F]{64,}")

TRAE_DB = (
    Path(os.environ.get("APPDATA", str(Path.home() / "AppData/Roaming")))
    / "Trae CN"
    / "ModularData"
    / "ai-agent"
    / "database.db"
)
KEY_FILE = (
    Path(os.environ.get("USERPROFILE", str(Path.home())))
    / ".ai-usage"
    / "trae-keys"
    / "trae-cn-ide.json"
)
HARNESS_MODULES = {"harness.dll", "ai_agent.dll"}
PROCESS_NAMES = {"trae cn.exe", "trae.exe"}

k32 = ctypes.WinDLL("kernel32", use_last_error=True)

PROCESS_QUERY_INFORMATION = 0x0400
PROCESS_VM_READ = 0x0010
TH32CS_SNAPPROCESS = 0x00000002
TH32CS_SNAPMODULE = 0x00000008
TH32CS_SNAPMODULE32 = 0x00000010
MEM_COMMIT = 0x1000
PAGE_GUARD = 0x100


class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wt.DWORD),
        ("cntUsage", wt.DWORD),
        ("th32ProcessID", wt.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wt.DWORD),
        ("cntThreads", wt.DWORD),
        ("th32ParentProcessID", wt.DWORD),
        ("pcPriClassBase", wt.LONG),
        ("dwFlags", wt.DWORD),
        ("szExeFile", wt.WCHAR * 260),
    ]


class MODULEENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wt.DWORD),
        ("th32ModuleID", wt.DWORD),
        ("th32ProcessID", wt.DWORD),
        ("GlblcntUsage", wt.DWORD),
        ("ProccntUsage", wt.DWORD),
        ("modBaseAddr", ctypes.POINTER(ctypes.c_byte)),
        ("modBaseSize", wt.DWORD),
        ("hModule", ctypes.c_void_p),
        ("szModule", wt.WCHAR * 256),
        ("szExePath", wt.WCHAR * 260),
    ]


class MEMORY_BASIC_INFORMATION64(ctypes.Structure):
    _fields_ = [
        ("BaseAddress", ctypes.c_ulonglong),
        ("AllocationBase", ctypes.c_ulonglong),
        ("AllocationProtect", wt.DWORD),
        ("__alignment1", wt.DWORD),
        ("RegionSize", ctypes.c_ulonglong),
        ("State", wt.DWORD),
        ("Protect", wt.DWORD),
        ("Type", wt.DWORD),
        ("__alignment2", wt.DWORD),
    ]


k32.OpenProcess.argtypes = [wt.DWORD, wt.BOOL, wt.DWORD]
k32.OpenProcess.restype = ctypes.c_void_p
k32.CloseHandle.argtypes = [ctypes.c_void_p]
k32.CloseHandle.restype = wt.BOOL
k32.CreateToolhelp32Snapshot.argtypes = [wt.DWORD, wt.DWORD]
k32.CreateToolhelp32Snapshot.restype = ctypes.c_void_p
k32.Process32FirstW.argtypes = [ctypes.c_void_p, ctypes.POINTER(PROCESSENTRY32W)]
k32.Process32FirstW.restype = wt.BOOL
k32.Process32NextW.argtypes = [ctypes.c_void_p, ctypes.POINTER(PROCESSENTRY32W)]
k32.Process32NextW.restype = wt.BOOL
k32.Module32FirstW.argtypes = [ctypes.c_void_p, ctypes.POINTER(MODULEENTRY32W)]
k32.Module32FirstW.restype = wt.BOOL
k32.Module32NextW.argtypes = [ctypes.c_void_p, ctypes.POINTER(MODULEENTRY32W)]
k32.Module32NextW.restype = wt.BOOL
k32.VirtualQueryEx.argtypes = [
    ctypes.c_void_p,
    ctypes.c_void_p,
    ctypes.POINTER(MEMORY_BASIC_INFORMATION64),
    ctypes.c_size_t,
]
k32.VirtualQueryEx.restype = ctypes.c_size_t
k32.ReadProcessMemory.argtypes = [
    ctypes.c_void_p,
    ctypes.c_void_p,
    ctypes.c_void_p,
    ctypes.c_size_t,
    ctypes.POINTER(ctypes.c_size_t),
]
k32.ReadProcessMemory.restype = wt.BOOL


def _valid_handle(handle):
    return handle not in (None, 0, -1, 0xFFFFFFFFFFFFFFFF)


def list_trae_pids():
    snap = k32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if not _valid_handle(snap):
        return []
    try:
        pe = PROCESSENTRY32W()
        pe.dwSize = ctypes.sizeof(PROCESSENTRY32W)
        ok = k32.Process32FirstW(snap, ctypes.byref(pe))
        pids = []
        while ok:
            if pe.szExeFile.lower() in PROCESS_NAMES:
                pids.append(pe.th32ProcessID)
            ok = k32.Process32NextW(snap, ctypes.byref(pe))
        return pids
    finally:
        k32.CloseHandle(snap)


def has_module(pid, names):
    snap = k32.CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid)
    if not _valid_handle(snap):
        return False
    try:
        me = MODULEENTRY32W()
        me.dwSize = ctypes.sizeof(MODULEENTRY32W)
        ok = k32.Module32FirstW(snap, ctypes.byref(me))
        while ok:
            if me.szModule.lower() in names:
                return True
            ok = k32.Module32NextW(snap, ctypes.byref(me))
        return False
    finally:
        k32.CloseHandle(snap)


def verify_key(key_hex, db_page):
    try:
        key = bytes.fromhex(key_hex)
    except ValueError:
        return False
    if len(key) != 32 or len(db_page) < PAGE_SIZE:
        return False
    iv_start = PAGE_SIZE - RESERVE_SIZE
    iv = db_page[iv_start:iv_start + 16]
    ciphertext = db_page[SALT_SIZE:iv_start]
    try:
        dec = Cipher(algorithms.AES(key), modes.CBC(iv)).decryptor()
        plain = dec.update(ciphertext) + dec.finalize()
    except Exception:
        return False
    if len(plain) < 4:
        return False
    page_size = int.from_bytes(plain[0:2], "big")
    return page_size in (4096, 1) and plain[2] in (1, 2) and plain[3] in (1, 2)


def search_buffer(data, db_page, seen):
    for match in HEX_RE.finditer(data):
        run = match.group(0)
        candidates = [run[:64]]
        if len(run) > 64:
            candidates.append(run[-64:])
        for cand in candidates:
            key_hex = cand.lower().decode("ascii")
            if key_hex in seen:
                continue
            seen.add(key_hex)
            if verify_key(key_hex, db_page):
                return key_hex
    return None


def scan_region(handle, base, size, db_page, seen):
    chunk = 4 * 1024 * 1024
    overlap = 256
    pos = 0
    tail = b""
    while pos < size:
        n = min(chunk, size - pos)
        buf = ctypes.create_string_buffer(n)
        read = ctypes.c_size_t(0)
        ok = k32.ReadProcessMemory(
            handle, ctypes.c_void_p(base + pos), buf, n, ctypes.byref(read)
        )
        if ok and read.value:
            data = tail + buf.raw[: read.value]
            found = search_buffer(data, db_page, seen)
            if found:
                return found
            tail = data[-overlap:]
        else:
            tail = b""
        pos += n
    return None


def scan_process(pid, db_page):
    handle = k32.OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, False, pid)
    if not handle:
        err = ctypes.get_last_error()
        print(f"  [跳过] 无法打开进程 {pid}（错误码 {err}，可能需要管理员权限）")
        return None
    seen = set()
    try:
        addr = 0x10000
        max_addr = 0x7FFFFFFF0000
        scanned = 0
        while addr < max_addr:
            mbi = MEMORY_BASIC_INFORMATION64()
            if not k32.VirtualQueryEx(
                handle, ctypes.c_void_p(addr), ctypes.byref(mbi), ctypes.sizeof(mbi)
            ):
                break
            size = mbi.RegionSize
            if size == 0:
                break
            base_prot = mbi.Protect & 0xFF
            if (
                mbi.State == MEM_COMMIT
                and base_prot in READABLE_PROTECT
                and not (mbi.Protect & PAGE_GUARD)
                and size <= (2 << 30)
            ):
                found = scan_region(handle, mbi.BaseAddress, size, db_page, seen)
                if found:
                    return found
                scanned += size
            addr = mbi.BaseAddress + size
        print(f"  已扫描 PID {pid} 内存约 {scanned // (1024 * 1024)} MB，未发现可用密钥")
        return None
    finally:
        k32.CloseHandle(handle)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", type=Path, default=TRAE_DB)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    try:
        admin = bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        admin = False
    print(f"管理员权限: {'是' if admin else '否（若打开进程失败，请用管理员终端重跑）'}")

    db = args.db
    if not db.exists():
        print(f"未找到数据库: {db}")
        return 2
    with open(db, "rb") as f:
        db_page = f.read(PAGE_SIZE)
    print(f"数据库: {db}")

    pids = [pid for pid in list_trae_pids() if has_module(pid, HARNESS_MODULES)]
    if not pids:
        print("没有找到加载 harness.dll / ai_agent.dll 的 Trae CN 进程，请先打开 Trae CN。")
        return 3
    print("待扫描进程 PID:", ", ".join(map(str, pids)))

    key_hex = None
    for pid in pids:
        print(f"扫描 PID {pid} ...")
        key_hex = scan_process(pid, db_page)
        if key_hex:
            break
    if not key_hex:
        print("未找到通过验证的密钥。请确认 Trae CN 已打开并登录、当前终端有足够权限后重试。")
        return 4

    print(f"[OK] 找到密钥并通过数据库校验: {key_hex[:6]}...{key_hex[-4:]}（共 {len(key_hex)} 位）")
    if args.dry_run:
        print("--dry-run: 未写入密钥文件")
        return 0

    KEY_FILE.parent.mkdir(parents=True, exist_ok=True)
    KEY_FILE.write_text(
        json.dumps({"enc_key": key_hex}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"已写入: {KEY_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
