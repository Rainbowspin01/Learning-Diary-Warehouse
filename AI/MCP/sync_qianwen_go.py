# -*- coding: utf-8 -*-
"""把千问App「千问Go!」的本地 Token 用量导入掘金 Usage 本地队列。

数据来源：
  %LOCALAPPDATA%\\Qianwen\\User Data\\qwen-agent\\<user>\\projects\\<project>\\sessions\\<session>\\thread-events.jsonl
写入：
  %USERPROFILE%\\.ai-usage\\queue\\<YYYY-MM>.jsonl
归属：source=qwen, collector=qianwen-go（面板归到 Qwen Code 名下）
可重复运行：相同 bucket 只在内容变化时追加，后写覆盖前写。

用法：
  python sync_qianwen_go.py --dry-run   # 只看会导入什么，不写文件
  python sync_qianwen_go.py             # 写入掘金 Usage 本地队列
"""

import argparse
import json
import os
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

SOURCE = "qwen"
COLLECTOR = "qianwen-go"
ALLOWED_USAGE_SOURCES = {"provider"}


def default_sessions_root():
    base = os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local"))
    return Path(base) / "Qianwen" / "User Data" / "qwen-agent"


def default_data_dir():
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / ".ai-usage"


def to_utc_half_hour(iso):
    if not isinstance(iso, str) or not iso.strip():
        return None
    text = iso.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    dt = dt.astimezone(timezone.utc)
    minute = 0 if dt.minute < 30 else 30
    return dt.replace(minute=minute, second=0, microsecond=0).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def to_non_neg(value):
    if isinstance(value, bool):
        return 0
    if isinstance(value, (int, float)) and value >= 0:
        return int(value)
    return 0


def bucket_key(row):
    return "{source}|{collector}|{model}|{project}|{hour_start}".format(
        source=row.get("source", ""),
        collector=(row.get("collector") or "").strip(),
        model=row.get("model", ""),
        project=row.get("project", ""),
        hour_start=row.get("hour_start", ""),
    )


def find_session_files(root):
    files = sorted(root.glob("*/projects/*/sessions/*/thread-events.jsonl"))
    if files:
        return files
    return sorted(root.glob("**/thread-events.jsonl"))


def parse_file(file_path):
    """返回 (project, items)；items 为 (hour, model, tokens, call_count) 列表。"""
    project = None
    items = []
    seen_ids = set()
    with open(file_path, "r", encoding="utf-8", errors="replace") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if event.get("type") == "session_meta":
                session = (event.get("payload") or {}).get("session") or {}
                cwd = session.get("cwd")
                if isinstance(cwd, str) and cwd.strip() and project is None:
                    project = Path(cwd.rstrip("\\/")).name or obstacle_name(cwd)
                continue
            if event.get("type") != "canonical_item":
                continue
            item = (event.get("payload") or {}).get("item") or {}
            if item.get("kind") != "usage":
                continue
            usage_source = item.get("usageSource")
            if usage_source is not None and usage_source not in ALLOWED_USAGE_SOURCES:
                continue
            usage = item.get("usage") or {}
            if not isinstance(usage, dict):
                continue
            item_id = item.get("id") or event.get("eventId")
            if item_id in seen_ids:
                continue
            seen_ids.add(item_id)
            hour = to_utc_half_hour(item.get("createdAt") or event.get("timestamp"))
            if not hour:
                continue
            model = item.get("model")
            if not isinstance(model, str) or not model.strip():
                baseline = usage.get("context_usage_baseline") or {}
                model = baseline.get("modelId") if isinstance(baseline, dict) else None
            if not isinstance(model, str) or not model.strip():
                model = "unknown"
            input_tokens = to_non_neg(usage.get("input_tokens"))
            output_tokens = to_non_neg(usage.get("output_tokens"))
            cached_input_tokens = to_non_neg(usage.get("cache_read_input_tokens"))
            cache_creation_tokens = to_non_neg(usage.get("cache_creation_input_tokens"))
            reasoning_tokens = to_non_neg(usage.get("reasoning_output_tokens"))
            if input_tokens + output_tokens + cached_input_tokens + cache_creation_tokens + reasoning_tokens == 0:
                continue
            items.append(
                (
                    hour,
                    model.strip(),
                    {
                        "input_tokens": input_tokens,
                        "output_tokens": output_tokens,
                        "cached_input_tokens": cached_input_tokens,
                        "cache_creation_input_tokens": cache_creation_tokens,
                        "reasoning_output_tokens": reasoning_tokens,
                    },
                )
            )
    if not project:
        # 目录结构：...\projects\<projectId>\sessions\<sessionId>\thread-events.jsonl
        parts = file_path.parts
        idx = parts.index("projects") if "projects" in parts else -1
        if idx >= 0 and idx + 1 < len(parts):
            project = parts[idx + 1]
        else:
            project = "千问Go"
    return project, items


def obstacle_name(path):
    cleaned = path.replace("\\", "/").rstrip("/")
    return cleaned.split("/")[-1] if cleaned else "千问Go"


def build_buckets(sessions_root):
    buckets = {}
    files = find_session_files(sessions_root)
    stats = {"files": len(files), "calls": 0, "skipped_files": 0}
    totals = {"input_tokens": 0, "output_tokens": 0, "cached_input_tokens": 0}
    for file_path in files:
        try:
            project, items = parse_file(file_path)
        except OSError as error:
            stats["skipped_files"] += 1
            print(f"[跳过] {file_path}: {error}")
            continue
        for hour, model, tokens in items:
            key = f"{SOURCE}|{COLLECTOR}|{model}|{project}|{hour}"
            bucket = buckets.get(key)
            if bucket is None:
                bucket = {
                    "hour_start": hour,
                    "source": SOURCE,
                    "model": model,
                    "project": project,
                    "collector": COLLECTOR,
                    "input_tokens": 0,
                    "output_tokens": 0,
                    "cached_input_tokens": 0,
                    "cache_creation_input_tokens": 0,
                    "reasoning_output_tokens": 0,
                    "total_tokens": 0,
                    "conversation_count": 0,
                }
                buckets[key] = bucket
            for field, value in tokens.items():
                bucket[field] += value
            bucket["total_tokens"] += sum(tokens.values())
            bucket["conversation_count"] += 1
            stats["calls"] += 1
            totals["input_tokens"] += tokens["input_tokens"]
            totals["output_tokens"] += tokens["output_tokens"]
            totals["cached_input_tokens"] += tokens["cached_input_tokens"]
    return buckets, stats, totals


def load_existing(data_dir):
    existing = {}
    queue_dir = data_dir / "queue"
    if not queue_dir.exists():
        return existing
    for month_file in sorted(queue_dir.glob("*.jsonl")):
        try:
            with open(month_file, "r", encoding="utf-8", errors="replace") as handle:
                for line in handle:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        row = json.loads(line)
                    except ValueError:
                        continue
                    if row.get("source") == SOURCE and (row.get("collector") or "").strip() == COLLECTOR:
                        existing[bucket_key(row)] = row
        except OSError:
            continue
    return existing


def same_bucket(a, b):
    return json.dumps(a, ensure_ascii=False, sort_keys=True) == json.dumps(
        b, ensure_ascii=False, sort_keys=True
    )


def update_manifest(data_dir, appended, all_buckets, dry_run):
    manifest_path = data_dir / "manifest.json"
    manifest = None
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            manifest = None
    files_by_month = {}
    if isinstance(manifest, dict) and isinstance(manifest.get("files"), list):
        for entry in manifest["files"]:
            if isinstance(entry, dict) and entry.get("month"):
                files_by_month[entry["month"]] = dict(entry)
    touched = defaultdict(list)
    for row in all_buckets.values():
        touched[row["hour_start"][:7]].append(row)
    for month, rows in touched.items():
        entry = files_by_month.get(month) or {
            "month": month,
            "path": f"queue/{month}.jsonl",
            "firstHour": None,
            "lastHour": None,
        }
        for row in rows:
            hour = row["hour_start"]
            if not entry.get("firstHour") or hour < entry["firstHour"]:
                entry["firstHour"] = hour
            if not entry.get("lastHour") or hour > entry["lastHour"]:
                entry["lastHour"] = hour
        files_by_month[month] = entry
    files = [files_by_month[m] for m in sorted(files_by_month)]
    months = [entry["month"] for entry in files]
    manifest_new = {
        "activeMonth": months[-1] if months else datetime.now(timezone.utc).strftime("%Y-%m"),
        "files": files,
    }
    if dry_run:
        return manifest_new
    tmp = manifest_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(manifest_new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, manifest_path)
    return manifest_new


def main():
    parser = argparse.ArgumentParser(description="把千问Go用量导入掘金 Usage 本地队列")
    parser.add_argument("--root", type=Path, default=default_sessions_root())
    parser.add_argument("--data-dir", type=Path, default=default_data_dir())
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if not args.root.exists():
        print(f"未找到千问Go数据目录: {args.root}")
        return 2

    buckets, stats, totals = build_buckets(args.root)
    print(f"扫描会话文件: {stats['files']} 个，usage 调用: {stats['calls']} 次，聚合桶: {len(buckets)} 个")
    print(
        "合计 tokens: input={input_tokens:,} output={output_tokens:,} cache_read={cached_input_tokens:,}".format(
            **totals
        )
    )
    if stats["files"] == 0:
        print("没有找到 thread-events.jsonl，请先在千问App 里使用过千问Go。")
        return 3

    existing = load_existing(args.data_dir)
    changed = []
    for key, bucket in buckets.items():
        old = existing.get(key)
        if old is None or not same_bucket(old, bucket):
            changed.append(bucket)
    print(f"需要写入/更新: {len(changed)} 个桶（其余与本地队列一致）")
    for bucket in sorted(changed, key=lambda row: row["hour_start"])[:5]:
        print(
            "  {hour_start}  {model}  {project}  total={total_tokens:,}  calls={conversation_count}".format(
                **bucket
            )
        )
    if len(changed) > 5:
        print(f"  ... 其余 {len(changed) - 5} 个桶")
    if args.dry_run:
        print("--dry-run: 未写入队列")
        return 0
    if not changed:
        print("本地队列已是最新，无需写入")
        return 0

    queue_dir = args.data_dir / "queue"
    queue_dir.mkdir(parents=True, exist_ok=True)
    by_month = defaultdict(list)
    for bucket in changed:
        by_month[bucket["hour_start"][:7]].append(bucket)
    for month, rows in by_month.items():
        month_file = queue_dir / f"{month}.jsonl"
        payload = "".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in rows)
        with open(month_file, "a", encoding="utf-8", newline="\n") as handle:
            handle.write(payload)
        print(f"已追加 {len(rows)} 个桶到 {month_file}")
    update_manifest(args.data_dir, by_month, buckets, args.dry_run)
    print("已更新 manifest.json")
    print("完成。刷新或重开掘金 Usage 面板即可看到 Qwen 下的用量。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
