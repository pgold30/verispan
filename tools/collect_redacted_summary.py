#!/usr/bin/env python3
"""Customer-run, strictly read-only Pilot Intake Helper for Verispan.

Purpose:
  Let cautious GKE teams (banks, fintech, regulated enterprises) generate ONE redacted
  JSON locally (recommendations, aggregate BigQuery SKUs, node pool settings) — zero agents, zero credentials sent
  to Verispan, zero writes to Google Cloud, zero raw CSV upload to any backend.

Privacy & safety guarantees (inspectable line-by-line):
  - Uses ONLY Python standard library + optional local read-only `gcloud` / `bq` CLI calls.
  - NEVER writes, creates, modifies, or deletes any cloud resource.
  - Replaces workload, recommendation, and owner names with per-run RANDOM local aliases
    (NOT deterministic unsalted SHA-256 hashes, which are pseudonymization under GDPR).
    An optional `--save-map-local` file stays strictly in your own environment.
  - `--csv` mode enforces a strict COLUMN ALLOWLIST, drops every non-allowlisted column
    (emails, user_id, order_id, labels, descriptions, IPs, resource names), aggregates
    SKU rows with Decimal math, and never forwards raw row-level billing records.
  - `--cluster` reads one cluster's node pool settings and keeps only machine type, disk
    settings, node counts and autoscaling. Cluster and pool names become random aliases;
    zones are counted, not listed; labels, tags, networks and service accounts are dropped.
  - Fail-closed redaction gate rejects emails, IPv4, IPv6, `projects/...` URIs,
    billing account IDs, and common key/JWT/token prefixes before writing — without
    echoing the matched sensitive value.
  - Includes `--sample` offline mode so you can verify the exact output format with zero
    cloud access.

Usage:
  # Offline dry-run (no credentials, no cloud calls):
  python3 collect_redacted_summary.py --sample --out redacted-pilot-intake.json

  # Local CSV allowlist + random-alias scrubbing (never uploads CSV):
  python3 collect_redacted_summary.py \
    --csv export.csv \
    --project YOUR_PROJECT_ID \
    --out redacted-pilot-intake.json

  # Live read-only export run locally by the customer (never shares credentials):
  python3 collect_redacted_summary.py \
    --project YOUR_PROJECT_ID \
    --region us-central1 \
    --billing-table YOUR_PROJECT.DATASET.gcp_billing_export_resource_v1_... \
    --cluster YOUR_CLUSTER \
    --cluster-location YOUR_CLUSTER_REGION_OR_ZONE \
    --out redacted-pilot-intake.json
"""

from __future__ import annotations

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import itertools
import json
import re
import secrets
import subprocess
import sys
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any

# Fail-closed sensitive-data detectors (never echoed on failure)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
IPV6_RE = re.compile(
    r"(?<![A-Za-z0-9:])(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{0,4}(?![A-Za-z0-9:])"
)
PROJECT_URI_RE = re.compile(r"projects/[^/\s\"']+")
BILLING_ID_RE = re.compile(r"\b[0-9A-F]{6}-[0-9A-F]{6}-[0-9A-F]{6}\b")
SECRET_RE = re.compile(
    r"(?:ya29\.[A-Za-z0-9_\-.]+|AIza[0-9A-Za-z_\-]{20,}|ghp_[A-Za-z0-9]{20,}|"
    r"AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}|"
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----)"
)

# Strict column allowlist for --csv mode (everything else is dropped before output)
ALLOWED_CSV_COLUMNS = frozenset({
    "service",
    "sku",
    "gross_usd",
    "credits_usd",
    "promotions_usd",
    "currency",
    "workload",
    "owner",
    "recommender_subtype",
    "projected_monthly_usd",
    "telemetry_complete",
    "pool_min_nodes_pinned",
    "prior_verified",
    "current_verified",
    "prior_usd",
    "current_usd",
})

# Machine, disk and profile names are plain Google product words; anything else is dropped.
SETTING_WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,39}")

# Strict regex allowlists for BigQuery table and project filter inputs
BILLING_TABLE_RE = re.compile(r"^[a-z][a-z0-9-]{1,62}\.[A-Za-z_][A-Za-z0-9_]{0,1023}\.[A-Za-z_][A-Za-z0-9_]{0,1023}$")
PROJECT_FILTER_RE = re.compile(r"^[a-z][a-z0-9-]{1,62}$")
DEFAULT_MAX_BYTES_BILLED = 1073741824  # 1 GiB
BQ_SKU_LIMIT = 500
REDACTION_PATTERNS_CHECKED = [
    "project_id",
    "email",
    "ipv4",
    "ipv6",
    "billing_id",
    "secret_or_token",
    "project_uri",
]

MAX_CSV_BYTES = 10 * 1024 * 1024  # 10 MiB local guard


def _tool_sha256() -> str:
    return hashlib.sha256(Path(__file__).resolve().read_bytes()).hexdigest()


def _build_redaction_manifest(
    *,
    project_filter_applied: bool,
    max_bytes_billed: int | None,
    columns_dropped: int,
    truncated_sku_count: int = 0,
) -> dict[str, Any]:
    return {
        "tool_sha256": _tool_sha256(),
        "project_filter_applied": project_filter_applied,
        "max_bytes_billed": max_bytes_billed,
        "columns_dropped": columns_dropped,
        "truncated_sku_count": truncated_sku_count,
        "patterns_checked": list(REDACTION_PATTERNS_CHECKED),
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


class AliasMap:
    """Per-run CSPRNG alias generator.

    Generates non-reversible random tokens (e.g. `wl-a4f19c`) so no deterministic hash
    of a real identifier, team name, email, or resource URI leaves the customer VPC.
    """

    def __init__(self) -> None:
        self._by_kind: dict[str, dict[str, str]] = {}
        self._used: dict[str, set[str]] = {}

    def alias(self, kind: str, raw: str) -> str:
        key = str(raw or "").strip() or "unknown"
        bucket = self._by_kind.setdefault(kind, {})
        if key in bucket:
            return bucket[key]
        used = self._used.setdefault(kind, set())
        while True:
            token = f"{kind}-{secrets.token_hex(3)}"
            if token not in used:
                used.add(token)
                bucket[key] = token
                return token

    def export_local_only(self) -> dict[str, dict[str, str]]:
        """Return mapping strictly for customer-side local storage (never sent to Verispan)."""
        return {kind: {alias: orig for orig, alias in mapping.items()} for kind, mapping in self._by_kind.items()}


def redact_text(value: str, project_id: str | None = None) -> str:
    txt = str(value or "")
    if project_id:
        txt = txt.replace(project_id, "<REDACTED_PROJECT>")
    txt = SECRET_RE.sub("<REDACTED_SECRET>", txt)
    txt = EMAIL_RE.sub("<REDACTED_EMAIL>", txt)
    txt = IPV4_RE.sub("<REDACTED_IP>", txt)
    txt = IPV6_RE.sub("<REDACTED_IPV6>", txt)
    txt = PROJECT_URI_RE.sub("projects/<REDACTED_PROJECT>", txt)
    txt = BILLING_ID_RE.sub("<REDACTED_BILLING_ID>", txt)
    return txt


HOUR_RE = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:00:00Z")


def assert_redacted(payload: dict[str, Any], project_id: str | None = None) -> None:
    """Fail closed if any sensitive identifier survived redaction. Never echoes matches."""
    serialized = json.dumps(payload, indent=2)
    checks: list[tuple[str, bool]] = [
        ("project_id", bool(project_id and project_id in serialized)),
        ("email", bool(EMAIL_RE.search(serialized))),
        ("ipv4", bool(IPV4_RE.search(serialized))),
        ("ipv6", bool(IPV6_RE.search(serialized))),
        ("billing_id", bool(BILLING_ID_RE.search(serialized))),
        ("secret_or_token", bool(SECRET_RE.search(serialized))),
    ]
    # Allow literal placeholder `projects/<REDACTED_PROJECT>` only
    stripped_uris = serialized.replace("projects/<REDACTED_PROJECT>", "")
    checks.append(("project_uri", bool(PROJECT_URI_RE.search(stripped_uris))))
    failed = [label for label, hit in checks if hit]
    if failed:
        raise RuntimeError(
            f"Redaction check failed ({', '.join(failed)} detected); nothing written."
        )


def _to_decimal(raw: Any, default: str = "0") -> Decimal:
    txt = str(raw if raw not in (None, "") else default).strip()
    # Handle comma-formatted amounts such as "1,200.50" or "-1,234,567.89"
    if re.fullmatch(r"[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?", txt):
        txt = txt.replace(",", "")
    try:
        val = Decimal(txt)
    except InvalidOperation as exc:
        raise ValueError(f"Non-numeric amount in allowlisted column: {txt[:20]!r}") from exc
    if not val.is_finite():
        raise ValueError("Non-finite numeric value rejected.")
    return val


def _to_bool_or_none(raw: Any) -> bool | None:
    txt = str(raw or "").strip().lower()
    if txt in ("true", "1", "yes"):
        return True
    if txt in ("false", "0", "no"):
        return False
    return None


def _run_readonly(cmd: list[str], timeout_s: int = 120) -> str:
    proc = subprocess.run(cmd, text=True, capture_output=True, timeout=timeout_s, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"Read-only command failed ({proc.returncode}): {proc.stderr.strip()[:400]}")
    return proc.stdout


def _recommendation_locations(project: str, region: str) -> list[str]:
    """Google lists VM advice per zone, so a region alone would miss it."""
    if re.fullmatch(r"[a-z]+-[a-z]+\d+-[a-z]", region):
        return [region]
    try:
        raw = _run_readonly([
            "gcloud", "compute", "zones", "list", f"--project={project}",
            f"--filter=region:({region})", "--format=json(name)",
        ])
        return [region, *sorted(str(z["name"]) for z in json.loads(raw or "[]"))]
    except Exception as exc:
        sys.stderr.write(f"Note: could not list zones, so VM advice may be missing ({exc})\n")
        return [region]


def _changed_resource(item: dict[str, Any]) -> str:
    """The resource a recommendation changes, so two for the same one get the same code."""
    for group in (item.get("content") or {}).get("operationGroups") or []:
        for op in group.get("operations") or []:
            # An "add" step names something new, such as the backup taken before a disk is deleted.
            if op.get("resource") and op.get("action") != "add":
                return str(op["resource"])
    return str((item.get("targetResources") or [item.get("name") or ""])[0])


def _word(raw: Any) -> str | None:
    txt = str(raw or "")
    return txt if SETTING_WORD_RE.fullmatch(txt) else None


def _count(raw: Any) -> int | None:
    # Google returns some counts as text ("50") and leaves out fields that are not set.
    txt = str(raw if raw is not None else "")
    return int(txt) if re.fullmatch(r"\d{1,9}", txt) else None


def _request_change(item: dict[str, Any]) -> dict[str, int] | None:
    """The CPU request Google sees and suggests, in thousandths of a CPU. Two numbers, no names."""
    details = ((item.get("content") or {}).get("overview") or {}).get("recommendationDetails") or {}
    points = [p for p in details.get("dataPoints") or [] if p.get("key") == "CPU_REQUEST"]
    now, suggested = (_count(points[0].get("value")), _count(points[0].get("recommendedValue"))) if len(points) == 1 else (None, None)
    return {"cpu_m_now": now, "cpu_m_suggested": suggested} if now and suggested else None


def summarize_cluster(cluster: dict[str, Any], aliases: AliasMap) -> dict[str, Any]:
    """Keep only the listed settings of one cluster. Every other field is dropped."""
    autopilot = (cluster.get("autopilot") or {}).get("enabled") is True
    pools: list[dict[str, Any]] = []
    for pool in cluster.get("nodePools") or []:
        cfg = pool.get("config") or {}
        disk = cfg.get("bootDisk") or {}
        scaling = pool.get("autoscaling") or {}
        enabled = scaling.get("enabled") is True
        total_min = _count(scaling.get("totalMinNodeCount"))
        zone_min = _count(scaling.get("minNodeCount"))
        total_max = _count(scaling.get("totalMaxNodeCount"))
        zone_max = _count(scaling.get("maxNodeCount"))
        low = total_min if total_min is not None else (zone_min if zone_min is not None else 0)
        high = total_max if total_max is not None else (zone_max if zone_max is not None else 0)
        pools.append({
            "pool": aliases.alias("pool", str(pool.get("name") or "")),
            "machine_type": _word(cfg.get("machineType")),
            "spot": cfg.get("spot") is True or cfg.get("preemptible") is True,
            "disk_type": _word(disk.get("diskType") or cfg.get("diskType")),
            "disk_size_gb": _count(disk.get("sizeGb") or cfg.get("diskSizeGb")),
            "disk_iops_set": _count(disk.get("provisionedIops")),
            "disk_throughput_set": _count(disk.get("provisionedThroughput")),
            "initial_nodes_per_zone": _count(pool.get("initialNodeCount")),
            "zone_count": len(pool.get("locations") or cluster.get("locations") or []),
            "autoscaling_enabled": enabled,
            "min_nodes": low if enabled else None,
            "max_nodes": high if enabled else None,
            "limits_apply_to": ("whole pool" if total_max is not None else "each zone") if enabled else None,
            # Autopilot manages its own nodes, so the question does not apply there.
            "pool_can_shrink": None if autopilot else enabled and high > low,
        })
    return {
        "cluster": aliases.alias("cluster", str(cluster.get("name") or "")),
        "autopilot": autopilot,
        "zone_count": len(cluster.get("locations") or []),
        "autoscaling_profile": _word((cluster.get("autoscaling") or {}).get("autoscalingProfile")),
        "node_pools": pools,
    }


def collect_sample() -> dict[str, Any]:
    return {
        "provenance": "Offline synthetic dry-run (collect_redacted_summary.py --sample)",
        "is_synthetic": True,
        "privacy_mode": "random_local_aliases_no_raw_identifiers",
        "recommendations": [
            {
                "id": "rec-sample-001",
                "recommenderSubtype": "RIGHTSIZE_POD",
                "workload": "wl-sample-a",
                "owner": "team-sample-a",
                "description": "Reduce CPU requests by 30% on wl-sample-a",
                "primaryImpact": {
                    "costProjection": {"cost": {"currencyCode": "USD", "units": "-1200", "nanos": 0}}
                },
                "telemetry_complete": False,
                "verispan_context": {"pool_min_nodes_pinned": True},
            }
        ],
        "bigquery_aggregate_skus": [
            {"service": "Compute Engine", "sku": "C3 Instance Core running in Americas", "gross_usd": 420.50, "credits_usd": 0.0},
            {"service": "Compute Engine", "sku": "Hyperdisk Balanced IOPS in Iowa", "gross_usd": 48.20, "credits_usd": 0.0},
        ],
        "bigquery_period": {"first_hour": "2026-11-01T00:00:00Z", "last_hour": "2026-12-01T00:00:00Z"},
        "bigquery_currency": "USD",
        "gke_settings": {
            "cluster": "cluster-sample-a",
            "autopilot": False,
            "zone_count": 3,
            "autoscaling_profile": "BALANCED",
            "node_pools": [{
                "pool": "pool-sample-a",
                "machine_type": "n2-standard-4",
                "spot": False,
                "disk_type": "hyperdisk-balanced",
                "disk_size_gb": 50,
                "disk_iops_set": None,
                "disk_throughput_set": None,
                "initial_nodes_per_zone": 1,
                "zone_count": 3,
                "autoscaling_enabled": True,
                "min_nodes": 4,
                "max_nodes": 4,
                "limits_apply_to": "whole pool",
                "pool_can_shrink": False,
            }],
        },
        "redaction_verified": True,
        "redaction_manifest": _build_redaction_manifest(
            project_filter_applied=False,
            max_bytes_billed=None,
            columns_dropped=0,
        ),
    }


def collect_from_csv(
    csv_path: Path,
    aliases: AliasMap,
    project_id: str | None = None,
) -> dict[str, Any]:
    """Allowlist columns from a local CSV, alias identifiers randomly, aggregate SKUs."""
    # Check file size BEFORE reading full bytes into memory
    if csv_path.stat().st_size > MAX_CSV_BYTES:
        raise ValueError(f"CSV exceeds {MAX_CSV_BYTES} byte local limit.")
    raw_bytes = csv_path.read_bytes()
    if len(raw_bytes) > MAX_CSV_BYTES:
        raise ValueError(f"CSV exceeds {MAX_CSV_BYTES} byte local limit.")
    text = raw_bytes.decode("utf-8-sig")
    reader = csv.DictReader(text.splitlines())
    if not reader.fieldnames:
        raise ValueError("CSV has no header row.")

    normalized_headers = [h.strip().lower() for h in reader.fieldnames]
    dropped_count = sum(1 for h in normalized_headers if h not in ALLOWED_CSV_COLUMNS)
    kept_headers = [h for h in normalized_headers if h in ALLOWED_CSV_COLUMNS]
    if not kept_headers:
        raise ValueError(
            "CSV contains zero allowlisted columns. Nothing read or written."
        )

    sku_totals: dict[tuple[str, str], list[Decimal]] = {}
    split = "promotions_usd" in kept_headers
    recs_out: list[dict[str, Any]] = []
    unit_rows: list[dict[str, Any]] = []
    sku_currencies: set[str] = set()
    rec_currencies: set[str] = set()

    for row_raw in reader:
        row = {k.strip().lower(): (v or "").strip() for k, v in row_raw.items() if k and k.strip().lower() in ALLOWED_CSV_COLUMNS}
        raw_cur = (row.get("currency") or "").strip().upper()
        valid_cur = raw_cur if (len(raw_cur) == 3 and raw_cur.isalpha()) else None

        if row.get("service") or row.get("sku"):
            if valid_cur:
                sku_currencies.add(valid_cur)
                if len(sku_currencies) > 1:
                    raise ValueError(
                        f"Mixed currencies in CSV SKU rows ({', '.join(sorted(sku_currencies))}); cannot sum safely."
                    )
            svc = redact_text(row.get("service") or "Unknown Service", project_id)
            sku = redact_text(row.get("sku") or "Unknown SKU", project_id)
            gross = _to_decimal(row.get("gross_usd"), "0")
            credits = _to_decimal(row.get("credits_usd"), "0")
            acc = sku_totals.setdefault((svc, sku), [Decimal("0")] * 3)
            acc[0] += gross
            acc[1] += credits
            acc[2] += _to_decimal(row.get("promotions_usd"), "0")

        if row.get("recommender_subtype"):
            subtype = redact_text(row["recommender_subtype"], project_id)
            wl_alias = aliases.alias("wl", row.get("workload", ""))
            team_alias = aliases.alias("team", row.get("owner", ""))
            proj_amt = _to_decimal(row.get("projected_monthly_usd"), "0")
            units = int(proj_amt.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            currency = valid_cur or "USD"
            rec_currencies.add(currency)
            rec: dict[str, Any] = {
                "id": aliases.alias("rec", f"{subtype}:{row.get('workload', '')}:{len(recs_out)}"),
                "recommenderSubtype": subtype,
                "workload": wl_alias,
                "owner": team_alias,
                "description": f"{subtype} on {wl_alias}",
                "primaryImpact": {
                    "costProjection": {
                        "cost": {"currencyCode": currency, "units": str(-abs(units)), "nanos": 0}
                    }
                },
                "telemetry_complete": _to_bool_or_none(row.get("telemetry_complete")),
            }
            pinned = _to_bool_or_none(row.get("pool_min_nodes_pinned"))
            if pinned is not None:
                rec["verispan_context"] = {"pool_min_nodes_pinned": pinned}
            recs_out.append(rec)

        if row.get("prior_verified") and row.get("current_verified"):
            unit_rows.append({
                "workload": aliases.alias("wl", row.get("workload", "")),
                "prior_verified": int(_to_decimal(row["prior_verified"])),
                "current_verified": int(_to_decimal(row["current_verified"])),
                "prior_usd": float(_to_decimal(row.get("prior_usd"), "0").quantize(Decimal("0.01"))),
                "current_usd": float(_to_decimal(row.get("current_usd"), "0").quantize(Decimal("0.01"))),
                "credits_usd": float(_to_decimal(row.get("credits_usd"), "0").quantize(Decimal("0.01"))),
            })

    billing_currency: str | None = (
        next(iter(sku_currencies))
        if len(sku_currencies) == 1
        else (next(iter(rec_currencies)) if len(rec_currencies) == 1 else None)
    )

    skus_out = [
        {
            "service": svc,
            "sku": sku,
            "gross_usd": float(vals[0].quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)),
            "credits_usd": float(vals[1].quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)),
            **({"promotions_usd": float(vals[2].quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))} if split else {}),
        }
        for (svc, sku), vals in sorted(sku_totals.items(), key=lambda kv: kv[1][0], reverse=True)
    ]

    payload: dict[str, Any] = {
        "provenance": "Customer-run allowlisted & randomly aliased CSV summary (collect_redacted_summary.py --csv)",
        "is_synthetic": False,
        "privacy_mode": "column_allowlist_and_random_local_aliases",
        "dropped_non_allowlisted_columns": dropped_count,
        "recommendations": recs_out,
        "bigquery_aggregate_skus": skus_out,
        "bigquery_currency": billing_currency,
        "redaction_verified": True,
        "redaction_manifest": _build_redaction_manifest(
            project_filter_applied=False,
            max_bytes_billed=None,
            columns_dropped=dropped_count,
        ),
    }
    if unit_rows:
        payload["unit_economics_aggregates"] = unit_rows

    assert_redacted(payload, project_id)
    return payload


def collect_live_readonly(
    project: str,
    region: str,
    billing_table: str | None,
    aliases: AliasMap,
    cluster: str | None = None,
    cluster_location: str | None = None,
    project_filter: str | None = None,
    maximum_bytes_billed: int = DEFAULT_MAX_BYTES_BILLED,
) -> dict[str, Any]:
    if maximum_bytes_billed <= 0:
        raise ValueError("maximum_bytes_billed must be a positive integer.")
    if billing_table and not BILLING_TABLE_RE.fullmatch(billing_table):
        raise ValueError(
            "Invalid --billing-table format; expected strict project.dataset.table identifier."
        )
    if project_filter and not PROJECT_FILTER_RE.fullmatch(project_filter):
        raise ValueError(
            "Invalid --project-filter value; expected a valid GCP project ID."
        )

    recs_out: list[dict[str, Any]] = []
    # 1. Read-only GKE / Compute recommender listing (no write calls)
    recommenders = (
        "google.container.DiagnosisRecommender",
        "google.compute.instance.MachineTypeRecommender",
        "google.compute.instance.IdleResourceRecommender",
        "google.compute.disk.IdleResourceRecommender",
    )
    for location, recommender in itertools.product(_recommendation_locations(project, region), recommenders):
        try:
            raw = _run_readonly([
                "gcloud", "recommender", "recommendations", "list",
                f"--project={project}",
                f"--location={location}",
                f"--recommender={recommender}",
                "--format=json",
            ])
            for item in json.loads(raw or "[]"):
                raw_name = str(item.get("name") or recommender)
                raw_wl = _changed_resource(item) or raw_name
                subtype = redact_text(str(item.get("recommenderSubtype") or recommender), project)
                wl_alias = aliases.alias("wl", raw_wl)
                change = _request_change(item)
                recs_out.append({
                    "id": aliases.alias("rec", raw_name),
                    "recommenderSubtype": subtype,
                    "workload": wl_alias,
                    "owner": "Unassigned",
                    # Avoid forwarding free-text descriptions that might embed hostnames or emails
                    "description": f"{subtype} on {wl_alias}",
                    "primaryImpact": json.loads(redact_text(json.dumps(item.get("primaryImpact") or {}), project)),
                    **({"request_change": change} if change else {}),
                    "telemetry_complete": None,  # customer fills true/false after checking rush p95 & order counts
                })
        except Exception as exc:
            sys.stderr.write(f"Note: skipped {recommender} in {location} ({exc})\n")

    # 2. Optional read-only aggregate BigQuery SKU totals (last 30 days, NO resource names/labels/IDs)
    skus: list[dict[str, Any]] = []
    period: dict[str, str] | None = None
    billing_currency: str | None = None
    truncated_sku_count = 0
    if billing_table:
        if project_filter:
            where_project = f" AND project.id = '{project_filter}'"
        else:
            where_project = ""
            sys.stderr.write(
                "Warning: --project-filter omitted; if this is a shared billing-account export table, "
                "rows from every project will be aggregated.\n"
            )
        query = (
            "SELECT service.description AS service, sku.description AS sku, "
            # The columns are called _usd for older readers. The amounts are in the billing account's currency, named here.
            "ANY_VALUE(currency) AS currency, "
            "ROUND(SUM(cost), 2) AS gross_usd, "
            "ROUND(SUM((SELECT IFNULL(SUM(c.amount), 0) FROM UNNEST(credits) c)), 2) AS credits_usd, "
            # Trial, promotional and free-tier credits apart, so that commitment discounts count as part of the price.
            "ROUND(SUM((SELECT IFNULL(SUM(c.amount), 0) FROM UNNEST(credits) c WHERE c.type IN ('PROMOTION', 'FREE_TIER'))), 2) AS promotions_usd, "
            # The whole period, not only that of the kept lines: a new export can hold less than 30 days.
            "FORMAT_TIMESTAMP('%Y-%m-%dT%H:00:00Z', MIN(MIN(usage_start_time)) OVER ()) AS first_hour, "
            "FORMAT_TIMESTAMP('%Y-%m-%dT%H:00:00Z', MAX(MAX(usage_end_time)) OVER ()) AS last_hour, "
            "COUNT(*) OVER () AS total_skus "
            f"FROM `{billing_table}` "
            f"WHERE usage_start_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY){where_project} "
            f"GROUP BY 1, 2 ORDER BY gross_usd DESC LIMIT {BQ_SKU_LIMIT}"
        )
        raw_bq = _run_readonly([
            "bq", "query",
            f"--project_id={project}",
            "--use_legacy_sql=false",
            f"--maximum_bytes_billed={maximum_bytes_billed}",
            "--format=json",
            "--quiet",
            query,
        ])
        bq_rows = json.loads(raw_bq or "[]")
        total_skus = None
        for row in bq_rows:
            code = str(row.get("currency") or "")
            if len(code) == 3 and code.isalpha() and code.isupper():
                billing_currency = code
            if period is None and HOUR_RE.fullmatch(str(row.get("first_hour"))) and HOUR_RE.fullmatch(str(row.get("last_hour"))):
                period = {"first_hour": row["first_hour"], "last_hour": row["last_hour"]}
            if total_skus is None:
                total_skus = _count(row.get("total_skus"))
            skus.append({
                "service": redact_text(row.get("service", ""), project),
                "sku": redact_text(row.get("sku", ""), project),
                "gross_usd": float(_to_decimal(row.get("gross_usd"), "0").quantize(Decimal("0.01"))),
                "credits_usd": float(_to_decimal(row.get("credits_usd"), "0").quantize(Decimal("0.01"))),
                "promotions_usd": float(_to_decimal(row.get("promotions_usd"), "0").quantize(Decimal("0.01"))),
            })
        if total_skus is not None and total_skus > len(skus):
            truncated_sku_count = total_skus - len(skus)
            sys.stderr.write(
                f"Note: {truncated_sku_count} tail SKU row(s) omitted above LIMIT {BQ_SKU_LIMIT} "
                f"({len(skus)} of {total_skus} returned).\n"
            )

    # 3. Optional read-only settings of one cluster (allowlisted fields only, names aliased)
    settings: dict[str, Any] | None = None
    if cluster:
        raw_cluster = _run_readonly([
            "gcloud", "container", "clusters", "describe", cluster,
            f"--project={project}",
            f"--location={cluster_location or region}",
            "--format=json(name,locations,autopilot.enabled,autoscaling.autoscalingProfile,nodePools)",
        ])
        settings = summarize_cluster(json.loads(raw_cluster), aliases)

    payload = {
        "provenance": "Customer-run redacted read-only export (collect_redacted_summary.py)",
        "is_synthetic": False,
        "privacy_mode": "random_local_aliases_no_raw_descriptions",
        "recommendations": recs_out,
        "bigquery_aggregate_skus": skus,
        "bigquery_period": period,
        "bigquery_currency": billing_currency,
        "gke_settings": settings,
        "redaction_verified": True,
        "redaction_manifest": _build_redaction_manifest(
            project_filter_applied=bool(project_filter),
            max_bytes_billed=maximum_bytes_billed if billing_table else None,
            columns_dropped=0,
            truncated_sku_count=truncated_sku_count,
        ),
    }
    assert_redacted(payload, project)
    return payload


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Read-only allowlisted & randomly aliased intake helper for Verispan"
    )
    ap.add_argument("--sample", action="store_true", help="Write offline synthetic sample JSON (zero cloud access)")
    ap.add_argument("--csv", default=None, help="Local CSV path to scrub via strict column allowlist + random aliases")
    ap.add_argument("--project", default=None, help="GCP project ID (stripped from output; required for live mode)")
    ap.add_argument("--region", default="us-central1", help="Region to read recommendations from, including its zones; a single zone also works")
    ap.add_argument("--billing-table", default=None, help="Optional BigQuery billing export table (project.dataset.table; aggregate SKUs only)")
    ap.add_argument("--project-filter", default=None, help="Optional project.id filter for shared BigQuery billing export tables")
    ap.add_argument("--maximum-bytes-billed", type=int, default=DEFAULT_MAX_BYTES_BILLED, help="BigQuery scan cap in bytes (default: 1073741824 / 1 GiB)")
    ap.add_argument("--cluster", default=None, help="Optional GKE cluster to read node pool settings from (name is aliased)")
    ap.add_argument("--cluster-location", default=None, help="Region or zone of --cluster (defaults to --region)")
    ap.add_argument("--save-map-local", default=None, help="Optional LOCAL-ONLY alias lookup file (never send to Verispan)")
    ap.add_argument("--out", required=True, help="Output redacted JSON file path")
    args = ap.parse_args()
    if args.cluster and (args.sample or args.csv):
        ap.error("--cluster works with --project only, not with --csv or --sample.")

    aliases = AliasMap()
    if args.sample:
        data = collect_sample()
    elif args.csv:
        data = collect_from_csv(Path(args.csv), aliases, args.project)
    else:
        if not args.project:
            ap.error("Provide --csv <file>, --project <ID>, or --sample for offline dry-run.")
        data = collect_live_readonly(
            args.project,
            args.region,
            args.billing_table,
            aliases,
            args.cluster,
            args.cluster_location,
            project_filter=args.project_filter,
            maximum_bytes_billed=args.maximum_bytes_billed,
        )

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

    if args.save_map_local:
        map_path = Path(args.save_map_local)
        map_path.parent.mkdir(parents=True, exist_ok=True)
        map_path.write_text(json.dumps(aliases.export_local_only(), indent=2) + "\n", encoding="utf-8")
        print(f"Saved LOCAL-ONLY alias map to {map_path} (KEEP INTERNAL — do not send to Verispan).")

    print(
        f"Wrote redacted intake JSON to {out_path} "
        f"({len(data['recommendations'])} recommendations, {len(data['bigquery_aggregate_skus'])} aggregate SKUs, "
        f"{len((data.get('gke_settings') or {}).get('node_pools', []))} node pools)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
