# -*- coding: utf-8 -*-
"""把 Open Design 的本地 Token 用量导入掘金 Usage 本地队列。

数据来源：
  %APPDATA%\\Open Design\\namespaces\\<ns>\\data\\runs\\<run>\\events.jsonl
项目名：
  %APPDATA%\\Open Design\\namespaces\\<ns>\\data\\app.sqlite 的 projects 表
写入：
  %USERPROFILE%\\.ai-usage\\queue\\<YYYY-MM>.jsonl
归属：source=opencode, collector=opendesign（面板归到 OpenCode 名下）
可重复运行：相同 bucket 只在内容变化时追加，后写覆盖前写。

用法：
  python sync_opendesign.py --dry-run   # 只看会导入什么，不写文件
  python sync_opendesign.py             # 写入掘金 Usage 本地队列
"""

import argparse
import json
import os
import sqlite3
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

SOURCE = "opencode"
COLLECTOR = "opendesign"


def default_namespaces_root():
    base = os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming"))
    return Path(base) / "Open Design" / "namespaces"


def default_data_dir():
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / ".ai-usage"


def to_utc_half_hour(value):
    if value is None:
        return None
    if isinstance(value, (int, float)):
        # epoch 毫秒
        try:
            dt = datetime.fromtimestamp(value / 1000.0, tz=timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        if text.isdigit():
            try:
                dt = datetime.fromtimestamp(int(text) / 1000.0, tz=timezone.utc)
            except (OverflowError, OSError, ValueError):
                return None
        else:
            if text.endswith("Z"):
                text = text[:-1] + "+00:00"
            try:
                dt = datetime.fromisoformat(text)
            except ValueError:
                return None
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            dt = dt.astimezone(timezone.utc)
    else:
        return None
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


def load_project_names(namespace_data_dir):
    db_path = namespace_data_dir / "app.sqlite"
    names = {}
    if not db_path.exists():
        return names
    try:
        con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
        try:
            for project_id, name in con.execute("select id, name from projects"):
                if isinstance(project_id, str) and project_id and isinstance(name, str) and name.strip():
                    names[project_id] = name.strip()
        finally:
            con.close()
    except sqlite3.Error:
        return names
    return names


def parse_events_file(file_path, project_names):
    starts = []  # (timestamp, model, project)
    steps = []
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
            data = event.get("data") if isinstance(event.get("data"), dict) else {}
            if event.get("event") == "start":
                model = data.get("model") if isinstance(data.get("model"), str) and data.get("model").strip() else None
                project = resolve_project(data, file_path, project_names)
                starts.append((event.get("timestamp"), model, project))
                continue
            if event.get("event") != "agent":
                continue
            if data.get("name") != "model_step_lifecycle" or data.get("phase") != "end":
                continue
            usage = data.get("usage")
            if not isinstance(usage, dict):
                continue
            event_id = event.get("id")
            if event_id and event_id in seen_ids:
                continue
            if event_id:
                seen_ids.add(event_id)
            ts = data.get("endedAtMs") or event.get("timestamp")
            hour = to_utc_half_hour(ts)
            if not hour:
                continue
            steps.append((ts, hour, usage))
    if not steps:
        return []

    # 为每一步挑选它之前最近一次 start 的 model/project
    start_ts = [to_epoch_ms(item[0]) for item in starts]
    default_model = next((item[1] for item in starts if item[1]), None) or "unknown"
    default_project = next((item[2] for item in starts if item[2]), None) or fallback_project(file_path)
    items = []
    for ts, hour, usage in steps:
        step_ms = to_epoch_ms(ts)
        model = default_model
        project = default_project
        chosen = None
        for idx, ms in enumerate(start_ts):
            if ms is None:
                continue
            if step_ms is not None and ms is not None and ms <= step_ms:
                chosen = idx
        if chosen is not None:
            model = starts[chosen][1] or default_model
            project = starts[chosen][2] or default_project
        input_tokens = to_non_neg(usage.get("inputTokens"))
        output_tokens = to_non_neg(usage.get("outputTokens"))
        cached_input_tokens = to_non_neg(usage.get("cacheReadTokens"))
        cache_creation_tokens = to_non_neg(usage.get("cacheWriteTokens"))
        reasoning_tokens = to_non_neg(usage.get("reasoningTokens"))
        total = input_tokens + output_tokens + cached_input_tokens + cache_creation_tokens + reasoning_tokens
        if total == 0:
            continue
        items.append(
            (
                hour,
                model.strip(),
                project,
                {
                    "input_tokens": input_tokens,
                    "output_tokens": output_tokens,
                    "cached_input_tokens": cached_input_tokens,
                    "cache_creation_input_tokens": cache_creation_tokens,
                    "reasoning_output_tokens": reasoning_tokens,
                },
            )
        )
    return items


def to_epoch_ms(value):
    if isinstance(value, (int, float)):
        return int(value)
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        if text.isdigit():
            return int(text)
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(text)
        except ValueError:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp() * 1000)
    return None


def resolve_project(data, file_path, project_names):
    project_id = data.get("projectId")
    if isinstance(project_id, str) and project_id.strip():
        return project_names.get(project_id.strip()) or project_id.strip()
    cwd = data.get("cwd")
    if isinstance(cwd, str) and cwd.strip():
        name = Path(cwd.rstrip("\\/")).name
        if name:
            return name
    return fallback_project(file_path)


def fallback_project(file_path):
    parts = file_path.parts
    if "runs" in parts:
        idx = parts.index("runs")
        if idx + 1 < len(parts):
            return parts[idx + 1]
    return "OpenDesign"


def find_event_files(namespaces_root):
    files = []
    for namespace_dir in sorted(namespaces_root.iterdir()) if namespaces_root.exists() else []:
        runs_dir = namespace_dir / "data" / "runs"
        if runs_dir.exists():
            files.extend(sorted(runs_dir.glob("*/events.jsonl")))
    return files


def build_buckets(namespaces_root):
    buckets = {}
    files = find_event_files(namespaces_root)
    stats = {"files": len(files), "calls": 0, "skipped_files": 0}
    totals = {"input_tokens": 0, "output_tokens": 0, "cached_input_tokens": 0, "reasoning_output_tokens": 0}
    project_names_cache = {}
    for file_path in files:
        namespace_data_dir = file_path.parents[2]  # .../data/runs/<run>/events.jsonl -> .../data
        if namespace_data_dir not in project_names_cache:
            project_names_cache[namespace_data_dir] = load_project_names(namespace_data_dir)
        project_names = project_names_cache[namespace_data_dir]
        try:
            items = parse_events_file(file_path, project_names)
        except OSError as error:
            stats["skipped_files"] += 1
            print(f"[跳过] {file_path}: {error}")
            continue
        for hour, model, project, tokens in items:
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
            for field in totals:
                totals[field] += tokens[field]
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


def update_manifest(data_dir, all_buckets, dry_run):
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
    parser = argparse.ArgumentParser(description="把 Open Design 用量导入掘金 Usage 本地队列")
    parser.add_argument("--root", type=Path, default=default_namespaces_root())
    parser.add_argument("--data-dir", type=Path, default=default_data_dir())
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if not args.root.exists():
        print(f"未找到 Open Design 数据目录: {args.root}")
        return 2

    buckets, stats, totals = build_buckets(args.root)
    print(f"扫描运行记录: {stats['files']} 个，模型步骤: {stats['calls']} 次，聚合桶: {len(buckets)} 个")
    print(
        "合计 tokens: input={input_tokens:,} output={output_tokens:,} cache_read={cached_input_tokens:,} reasoning={reasoning_output_tokens:,}".format(
            **totals
        )
    )
    if stats["files"] == 0:
        print("没有找到 Open Design 运行记录，请先在 Open Design 里使用过设计任务。")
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
    for month, rows in sorted(by_month.items()):
        month_file = queue_dir / f"{month}.jsonl"
        payload = "".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in rows)
        with open(month_file, "a", encoding="utf-8", newline="\n") as handle:
            handle.write(payload)
        print(f"已追加 {len(rows)} 个桶到 {month_file}")
    update_manifest(args.data_dir, buckets, args.dry_run)
    print("已更新 manifest.json")
    print("完成。刷新或重开掘金 Usage 面板即可看到 OpenCode 下的用量。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
