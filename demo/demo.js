(function () {
  "use strict";

  const FICTIONAL_RECORDS = [
    {
      id: "ns-checkout-resize-002",
      filterGroup: "verified",
      statusText: "✓ Sandbox Eligible",
      statusClass: "ok",
      title: "Checkout pod rightsizing (250m → 150m CPU) at +30% order growth",
      scope: "northstar-commerce-demo · prod/checkout-api",
      owner: "payments-sre (declared)",
      verdict: "Proceed with matched-volume tracking; unit cost improved -$1.00 / 1k orders despite total invoice rising +$1,700 from +30% order volume.",
      worth: "Matched-volume benefit $1,300 vs $2,000 one-time effort (-$700 first period net; requires $700 more to reach payback).",
      safe: "✓ Passed — 1,300,000 verified orders stored, 0 missing/duplicates, rush p95 132.1 ms (≤ 350 ms limit).",
      bill: "Gross invoice rose +$1,700 ($10,000 → $11,700) because demand added +$3,000 while efficiency saved -$1,300.",
      bars: [
        { label: "Baseline ($10.00/1k)", pct: 100, valueText: "$10.00 / 1k", warn: false },
        { label: "Current ($9.00/1k)", pct: 90, valueText: "$9.00 / 1k (-10%)", warn: false },
        { label: "Rush p95 vs 350 ms", pct: 37.7, valueText: "132.1 / 350 ms", warn: false }
      ],
      gates: [
        { name: "Service Gate", value: "✓ Passed (132.1 ms)" },
        { name: "Data Quality", value: "✓ Complete USD billing" },
        { name: "Persistence", value: "✓ Day-30 stable (Nov 10)" },
        { name: "Claim Status", value: "✓ Sandbox verified (fictional)" }
      ],
      memory: {
        banner: "Matched prior forecast · $300.00 below $1,600.00 pre-decision forecast",
        decisionAndReason: "Assessed on Oct 08: Forecasted $1,600 matched-volume gross benefit for 1.3M orders.",
        expectedFinance: "$300.00 below forecast ($1,300 observed vs $1,600 frozen plan; Demand +$3,000, Efficiency -$1,300, Net -$700 after $2,000 work).",
        expectedEng: "p95 132.1 ms ≤ 350 ms; zero order drops across 1.3M orders; Day-30 recheck stable on Nov 10.",
        whatChanged: "Order volume rose +30% (1.0M → 1.3M); efficiency held steady cleanly.",
        revisitWhen: "Check Dec settled invoice for remaining $700 payback breakeven · Accountable: payments-sre."
      },
      chain: [
        { seq: 1, kind: "import", actor: "payments-sre · 2026-10-08T10:00Z", digest: "sha256:9f2c81b0...e41a" },
        { seq: 2, kind: "review (engineering)", actor: "sre-reviewer · 2026-10-09T14:20Z", digest: "sha256:4a7d109c...8b02" },
        { seq: 3, kind: "review (finance)", actor: "finops-advisory · 2026-10-10T09:15Z", digest: "sha256:c1829e3f...019d" },
        { seq: 4, kind: "recheck (day-30)", actor: "verispan-check · 2026-11-10T08:00Z", digest: "sha256:7d3b44a1...f772" }
      ],
      handoff: "# Verispan Review Brief: ns-checkout-resize-002\n[FICTIONAL EXAMPLE — NORTHSTAR-COMMERCE-DEMO]\n\n- Verdict: Keep tracking payback ($700 remaining after $2,000 work).\n- Service Gate: PASS (132.1 ms rush p95 ≤ 350 ms; 1.3M orders).\n- Observed Decomposition: Demand +$3,000 | Efficiency -$1,300 | Gross Delta +$1,700.\n- Decision Memory Variance: -$300.00 vs frozen $1,600 plan."
    },
    {
      id: "ns-checkout-autoscale-001",
      filterGroup: "hold",
      statusText: "⏸ Hold / Worth Retesting",
      statusClass: "hold",
      title: "Checkout HPA autoscaling screening (5m trace vs 1h quiet window)",
      scope: "northstar-commerce-demo · staging/checkout-pod",
      owner: "platform-core (declared)",
      verdict: "Keep the fixed setup for now. Extended 1-hour quiet trace triggered Decision Memory: Worth retesting without claiming cash savings.",
      worth: "Not proven (~2.68% compute-only screening difference; unverified against bill).",
      safe: "✓ Passed latency limit (rush p95 107.8 ms vs 110.8 ms baseline ≤ 350 ms; 4,170 orders/arm).",
      bill: "Unknown (no BigQuery billing export attached; short test must never be annualized).",
      bars: [
        { label: "Fixed setup", pct: 100, valueText: "100% compute", warn: false },
        { label: "Flex candidate (est.)", pct: 97.3, valueText: "97.3% (est.)", warn: false },
        { label: "Rush p95 vs 250 ms SLO", pct: 43.1, valueText: "107.8 / 250 ms", warn: false }
      ],
      gates: [
        { name: "Service Gate", value: "✓ Passed (107.8 ms)" },
        { name: "Data Quality", value: "⏸ Incomplete (no billing)" },
        { name: "Persistence", value: "⏸ Modeled only" },
        { name: "Claim Status", value: "⏸ $0.00 (Hold)" }
      ],
      memory: {
        banner: "Worth retesting · Quiet trace extended + tightened 250 ms SLO",
        decisionAndReason: "Held previously: keep fixed baseline (0 realized savings attributed to hold).",
        expectedFinance: "Variance unavailable — short screening trace has zero frozen invoice forecast.",
        expectedEng: "SLO tightened from 350 ms to 250 ms; extra replica lingered during cool-down.",
        whatChanged: "Follow-up uses a longer quiet window and tighter 250 ms SLO; fresh check required.",
        revisitWhen: "Retest only if multi-hour quiet trace + BigQuery export show >$2,000/yr net · Accountable: platform-core."
      },
      chain: [
        { seq: 1, kind: "import", actor: "platform-core · 2026-11-28T16:00Z", digest: "sha256:1b4f903e...9d2c" },
        { seq: 2, kind: "review (engineering)", actor: "platform-core · 2026-11-29T11:00Z", digest: "sha256:6e8a21f4...3c11" },
        { seq: 3, kind: "memory (revisit_note)", actor: "finops-advisory · 2026-12-06T12:10Z", digest: "sha256:aa1904d2...550e" }
      ],
      handoff: "# Verispan Review Brief: ns-checkout-autoscale-001\n[HOLD — ZERO REALIZED SAVINGS CLAIMED]\n\n- Next Action: Replay multi-hour quiet window against 250 ms SLO and attach scoped billing.\n- Do not deploy HPA automation until cool-down cost < engineering work."
    },
    {
      id: "ns-metrics-gap-003",
      filterGroup: "evidence",
      statusText: "⚠ Restore Telemetry",
      statusClass: "hold",
      title: "Apparent idle batch workers blocked by metrics permission gap",
      scope: "northstar-commerce-demo · prod/batch-workers",
      owner: "unassigned (requires team confirmation)",
      verdict: "Restore measurement and repeat the check. Never scale down or shut down workloads from an empty chart.",
      worth: "Blocked — permission_denied prevented peak CPU/order telemetry collection.",
      safe: "⚠ Unknown — blank monitoring window cannot verify peak latency or queue depth.",
      bill: "Blocked — zero quantified savings attributed until telemetry coverage is restored.",
      bars: [
        { label: "Telemetry coverage", pct: 12, valueText: "12% (permission denied)", warn: true },
        { label: "Verified cash claim", pct: 0, valueText: "$0.00 (blocked)", warn: true }
      ],
      gates: [
        { name: "Service Gate", value: "⚠ Unknown telemetry" },
        { name: "Data Quality", value: "⚠ Incomplete (denied)" },
        { name: "Ownership", value: "⚠ Unassigned team" },
        { name: "Claim Status", value: "⚠ Blocked ($0.00)" }
      ],
      memory: {
        banner: "No comparable evidence — measurement must be restored before review",
        decisionAndReason: "Flagged Dec 08: Monitoring SA returned permission_denied during peak batch hours.",
        expectedFinance: "Variance unavailable — cannot estimate waste without verified utilization denominator.",
        expectedEng: "Grant roles/monitoring.viewer on batch-workers namespace and capture 7-day peak trace.",
        whatChanged: "No technical or financial baseline exists yet.",
        revisitWhen: "Re-import metrics + confirm accountable team alias · Accountable: unassigned."
      },
      chain: [
        { seq: 1, kind: "import", actor: "export-scanner · 2026-12-08T09:30Z", digest: "sha256:3c9a712b...110f" },
        { seq: 2, kind: "handoff (help_request)", actor: "finops-advisory · 2026-12-08T10:05Z", digest: "sha256:884c12ea...441b" }
      ],
      handoff: "# Verispan Review Brief: ns-metrics-gap-003\n[EVIDENCE-BEFORE-IDLE HOLD — NON-EXECUTABLE]\n\n- Finding: Monitoring read permission denied caused zero-CPU appearance.\n- Next Action: Grant scoped read-only Monitoring Viewer and assign accountable team alias."
    },
    {
      id: "ns-catalog-pool-004",
      filterGroup: "hold",
      statusText: "⏸ Prevent Pre-Check",
      statusClass: "wait",
      title: "Proposed 100-node GKE pool: 100 GiB pd-balanced boot disk",
      scope: "northstar-commerce-demo · terraform/catalog-pool",
      owner: "platform-core (declared)",
      verdict: "Proceed with safeguards before provisioning: 50 GiB hyperdisk-balanced yields 21.5 GiB allocatable ephemeral + the included disk performance.",
      worth: "Avoided future spend ~$644/mo ($6,824 Year-1 net modeled; NOT verified cash savings).",
      safe: "⏸ Safeguard required: verify 7-day peak ephemeral storage < 15.0 GiB and confirm N2/E2/C3 compatibility.",
      bill: "Pre-provisioning estimate only — no bill yet because nodes are not created.",
      bars: [
        { label: "100 GiB pd-balanced", pct: 100, valueText: "$1,000/mo boot disks", warn: true },
        { label: "50 GiB hyperdisk-balanced", pct: 35.6, valueText: "$356/mo (included performance)", warn: false }
      ],
      gates: [
        { name: "Prevent Rule", value: "VP-RULE-002" },
        { name: "Allocatable Ephemeral", value: "21.50 GiB (at 50 GiB)" },
        { name: "Premature CUD Check", value: "⏸ Blocked pre-rightsize" },
        { name: "Value Category", value: "Avoided future spend" }
      ],
      memory: null,
      chain: [
        { seq: 1, kind: "prevent_scan", actor: "platform-core · 2026-12-10T15:12Z", digest: "sha256:d45e901a...228c" }
      ],
      handoff: "# Verispan Prevent Brief: ns-catalog-pool-004\n[PRE-PROVISIONING ESTIMATE — NOT REALIZED CASH]\n\n- Current Plan: 100 x 100 GiB pd-balanced.\n- Proposed Plan: 100 x 50 GiB hyperdisk-balanced (after 7d ephemeral check < 15 GiB).\n- Note: Hold 1-yr/3-yr CUD commitments until post-deploy utilization stabilizes."
    }
  ];

  const state = {
    records: FICTIONAL_RECORDS.slice(),
    filter: "all",
    selectedId: FICTIONAL_RECORDS[0].id,
    lens: "all"
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function filteredRecords() {
    if (state.filter === "all") return state.records;
    return state.records.filter((r) => r.filterGroup === state.filter);
  }

  function renderQueue() {
    const list = document.getElementById("audit-list");
    clearNode(list);
    const allBtn = document.querySelector('.pill-btn[data-filter="all"]');
    if (allBtn) allBtn.textContent = `All (${state.records.length})`;
    const items = filteredRecords();
    if (!items.some((r) => r.id === state.selectedId) && items.length) {
      state.selectedId = items[0].id;
    }
    items.forEach((rec) => {
      const li = document.createElement("li");
      const btn = el("button", "audit-btn");
      btn.type = "button";
      btn.setAttribute("aria-current", String(rec.id === state.selectedId));
      const meta = el("div", "audit-meta");
      meta.appendChild(el("strong", "", rec.id));
      meta.appendChild(el("span", `pill ${rec.statusClass}`, rec.statusText));
      btn.appendChild(meta);
      btn.appendChild(el("span", "", rec.title));
      btn.addEventListener("click", () => {
        state.selectedId = rec.id;
        renderQueue();
        renderDetail();
        if (window.matchMedia("(max-width: 960px)").matches) {
          const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          document.getElementById("brief-card").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
        }
      });
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function renderDetail() {
    const rec = state.records.find((r) => r.id === state.selectedId) || state.records[0];
    if (!rec) return;

    document.getElementById("brief-id").textContent = rec.id;
    const stEl = document.getElementById("brief-status");
    stEl.className = `pill ${rec.statusClass}`;
    stEl.textContent = rec.statusText;
    document.getElementById("brief-owner").textContent = `Owner: ${rec.owner} · Scope: ${rec.scope}`;
    document.getElementById("brief-title").textContent = rec.title;
    document.getElementById("brief-verdict").textContent = rec.verdict;
    document.getElementById("q-worth").textContent = rec.worth;
    document.getElementById("q-safe").textContent = rec.safe;
    document.getElementById("q-bill").textContent = rec.bill;

    const barsRoot = document.getElementById("bars-root");
    clearNode(barsRoot);
    (rec.bars || []).forEach((b) => {
      const row = el("div", "bar-row");
      row.appendChild(el("span", "", b.label));
      const prog = el("progress", b.warn ? "bar-progress warn" : "bar-progress");
      prog.max = 100;
      prog.value = Math.max(0, Math.min(100, Number(b.pct || 0)));
      prog.setAttribute("aria-label", `${b.label}: ${b.valueText}`);
      row.appendChild(prog);
      row.appendChild(el("strong", "", b.valueText));
      barsRoot.appendChild(row);
    });

    const axesRoot = document.getElementById("axes-root");
    clearNode(axesRoot);
    (rec.gates || []).forEach((g) => {
      const box = el("div", "axis-box");
      box.appendChild(el("strong", "", g.name));
      box.appendChild(el("span", "", g.value));
      axesRoot.appendChild(box);
    });

    const memSec = document.getElementById("decision-memory");
    const memList = document.getElementById("mem-list");
    clearNode(memList);
    if (!rec.memory) {
      memSec.hidden = true;
    } else {
      memSec.hidden = false;
      document.getElementById("mem-banner").textContent = rec.memory.banner;
      const expectedText = state.lens === "eng"
        ? rec.memory.expectedEng
        : (state.lens === "fin" ? rec.memory.expectedFinance : `${rec.memory.expectedFinance} | ${rec.memory.expectedEng}`);
      [
        ["1. Decision and reason", rec.memory.decisionAndReason],
        ["2. Expected and observed", expectedText],
        ["3. What changed", rec.memory.whatChanged],
        ["4. Revisit when", rec.memory.revisitWhen]
      ].forEach(([k, v]) => {
        const box = el("div", "mem-item");
        box.appendChild(el("dt", "", k));
        box.appendChild(el("dd", "", v));
        memList.appendChild(box);
      });
    }

    const chainRows = document.getElementById("chain-rows");
    clearNode(chainRows);
    (rec.chain || []).forEach((c) => {
      const tr = document.createElement("tr");
      tr.appendChild(el("td", "", String(c.seq)));
      tr.appendChild(el("td", "", c.kind));
      const tdActor = document.createElement("td");
      const parts = String(c.actor).split(" · ");
      tdActor.appendChild(el("span", "chain-actor", parts[0]));
      if (parts[1]) tdActor.appendChild(el("small", "chain-time", parts[1]));
      tr.appendChild(tdActor);
      const tdHash = document.createElement("td");
      tdHash.appendChild(el("code", "", c.digest));
      tr.appendChild(tdHash);
      chainRows.appendChild(tr);
    });

    document.getElementById("handoff-preview").textContent = rec.handoff;
  }

  document.querySelectorAll(".pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filter = btn.dataset.filter;
      document.querySelectorAll(".pill-btn").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
      renderQueue();
      renderDetail();
    });
  });

  document.querySelectorAll(".lens-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lens = btn.dataset.lens;
      document.querySelectorAll(".lens-btn").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
      renderDetail();
    });
  });

  document.getElementById("copy-handoff").addEventListener("click", () => {
    const text = document.getElementById("handoff-preview").textContent;
    const status = document.getElementById("copy-status");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => { status.textContent = "Copied Markdown handoff brief locally."; },
        () => { status.textContent = "Copy blocked by browser; select the text box above to copy."; }
      );
    } else {
      status.textContent = "Select the Markdown box above to copy manually.";
    }
  });

  document.getElementById("csv-input").addEventListener("change", (evt) => {
    const file = evt.target.files && evt.target.files[0];
    const status = document.getElementById("csv-status");
    if (!file) return;
    if (file.size > 4096) {
      status.textContent = "Rejected: local demo accepts concise 4-column summary CSVs under 4 KB.";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result || "").trim().split(/\r?\n/);
      const hdr = (lines[0] || "").trim();
      if (hdr !== "prior_verified,current_verified,prior_usd,current_usd" || lines.length !== 2) {
        status.textContent = "Expected header 'prior_verified,current_verified,prior_usd,current_usd' and 1 row.";
        return;
      }
      const cols = lines[1].split(",").map((s) => Number(s.trim()));
      if (cols.length !== 4 || cols.some((n) => !Number.isFinite(n)) || cols[0] <= 0 || cols[1] <= 0 || cols[2] < 0 || cols[3] < 0) {
        status.textContent = "Invalid numbers in 4-column CSV row.";
        return;
      }
      const [pVer, cVer, pUsd, cUsd] = cols;
      const pRate = (pUsd / pVer) * 1000;
      const cRate = (cUsd / cVer) * 1000;
      const diffMatched = (pRate - cRate) * (cVer / 1000);
      const customRec = {
        id: "browser-csv-draft-001",
        filterGroup: "evidence",
        statusText: "⚠ Incomplete CSV Draft",
        statusClass: "hold",
        title: "Browser-loaded 4-column summary CSV draft (incomplete)",
        scope: "local-browser-tab · unverified scope",
        owner: "unassigned",
        verdict: "Incomplete 4-column summary draft — requires verified service gates, timestamps, and matched billing before counting savings.",
        worth: `Equal-volume matched diff: $${diffMatched.toFixed(2)} (cannot verify causation or net cash without telemetry & credits).`,
        safe: "⚠ Unverified — no latency p95, missing-order, or duplicate-order checks in a 4-column CSV.",
        bill: `Prior unit rate $${pRate.toFixed(2)}/1k vs Current $${cRate.toFixed(2)}/1k (gross before-credit estimate only).`,
        bars: [
          { label: "Prior rate / 1k", pct: 100, valueText: `$${pRate.toFixed(2)} / 1k`, warn: false },
          { label: "Current rate / 1k", pct: pRate > 0 ? Math.min(100, (cRate / pRate) * 100) : 0, valueText: `$${cRate.toFixed(2)} / 1k`, warn: cRate > pRate }
        ],
        gates: [
          { name: "Service Gate", value: "⚠ Missing in CSV" },
          { name: "Data Quality", value: "⚠ Incomplete (4 cols)" },
          { name: "Approvals", value: "⚠ None inferred" },
          { name: "Verified Savings", value: "⚠ $0.00 (Draft only)" }
        ],
        memory: null,
        chain: [{ seq: 1, kind: "csv_draft (browser only)", actor: "local-user · stays in tab", digest: "sha256:in-memory-draft" }],
        handoff: `# Incomplete 4-Column CSV Draft\n- Prior orders: ${pVer}, Prior USD: ${pUsd}\n- Current orders: ${cVer}, Current USD: ${cUsd}\n- Blocker: Attach service p95 telemetry, order integrity counts, timestamps, and approval records.`
      };
      state.records = [customRec, ...FICTIONAL_RECORDS];
      state.filter = "all";
      state.selectedId = customRec.id;
      document.querySelectorAll(".pill-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === "all")));
      status.textContent = "Loaded 4-column CSV draft locally inside this browser tab (zero upload).";
      renderQueue();
      renderDetail();
    };
    reader.readAsText(file);
  });

  renderQueue();
  renderDetail();
})();
