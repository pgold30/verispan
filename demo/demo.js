(function () {
  "use strict";

  const FICTIONAL_RECORDS = [
    {
      id: "ns-checkout-resize-002",
      filterGroup: "verified",
      statusText: "✓ Worth doing",
      statusClass: "ok",
      title: "Smaller checkout pods while orders grew 30%",
      scope: "northstar-commerce-demo · prod/checkout-api",
      owner: "payments-sre",
      verdict: "Keep it and check the next bill. Each 1,000 orders cost $1.00 less. The bill still rose $1,700, because orders grew 30%.",
      worth: "Not paid back yet. It saved $1,300 against $2,000 of work, so $700 is left to recover.",
      safe: "Yes. All 1,300,000 orders were stored once. At peak, 95% of requests took under 132.1 ms. Limit: 350 ms.",
      bill: "Yes, per order. The total rose from $10,000 to $11,700: growth added $3,000 and the change saved $1,300.",
      bars: [
        { label: "Before, per 1,000 orders", pct: 100, valueText: "$10.00", warn: false },
        { label: "After, per 1,000 orders", pct: 90, valueText: "$9.00 (10% less)", warn: false },
        { label: "Peak response (p95)", pct: 37.7, valueText: "132.1 of 350 ms", warn: false }
      ],
      gates: [
        { name: "Service at peak", value: "✓ Passed" },
        { name: "Bill data", value: "✓ Complete" },
        { name: "After 30 days", value: "✓ Still holding (10 Nov)" },
        { name: "Finance", value: "✓ Accepted (fictional)" }
      ],
      memory: {
        banner: "Saved $1,300. The team expected $1,600.",
        decisionAndReason: "8 October: go ahead. Expected to save $1,600 at 1.3 million orders.",
        expectedFinance: "$300 less than expected. After $2,000 of work, the first month is $700 short.",
        expectedEng: "Service held: 132.1 ms at peak, no lost orders, and the same result after 30 days.",
        whatChanged: "Orders grew from 1.0 to 1.3 million. The saving per order held.",
        revisitWhen: "The December bill closes. Is the $700 paid back? Owner: payments-sre."
      },
      chain: [
        { seq: 1, kind: "Data added", actor: "payments-sre · 2026-10-08T10:00Z", digest: "sha256:9f2c81b0...e41a" },
        { seq: 2, kind: "Engineering review", actor: "sre-reviewer · 2026-10-09T14:20Z", digest: "sha256:4a7d109c...8b02" },
        { seq: 3, kind: "Finance review", actor: "finops-advisory · 2026-10-10T09:15Z", digest: "sha256:c1829e3f...019d" },
        { seq: 4, kind: "30-day check", actor: "verispan-check · 2026-11-10T08:00Z", digest: "sha256:7d3b44a1...f772" }
      ],
      handoff: "# Smaller checkout pods\n[Fictional example]\n\n- Our advice: keep it. $700 is left to pay back after $2,000 of work.\n- Service: passed. 132.1 ms at peak, limit 350 ms, 1.3 million orders.\n- Bill: growth added $3,000, the change saved $1,300, so the total rose $1,700.\n- Last time: we expected $1,600, so it saved $300 less."
    },
    {
      id: "ns-checkout-autoscale-001",
      filterGroup: "hold",
      statusText: "⏸ On hold",
      statusClass: "hold",
      title: "Let checkout add and remove copies by itself",
      scope: "northstar-commerce-demo · staging/checkout-pod",
      owner: "platform-core",
      verdict: "Leave it as is for now. A short test showed a small difference. A longer one is worth running, but no saving counts yet.",
      worth: "Not proven. A short test showed about 2.68% less compute, and no bill confirms it.",
      safe: "Yes, in the short test. 107.8 ms at peak against 110.8 ms before, with 4,170 orders on each setup.",
      bill: "Not known. No bill is attached, and a short test says nothing about a year.",
      bars: [
        { label: "Fixed number of copies", pct: 100, valueText: "100% compute", warn: false },
        { label: "Automatic (estimate)", pct: 97.3, valueText: "97.3%", warn: false },
        { label: "Peak response (p95)", pct: 43.1, valueText: "107.8 of 250 ms", warn: false }
      ],
      gates: [
        { name: "Service at peak", value: "✓ Passed" },
        { name: "Bill data", value: "⏸ No bill yet" },
        { name: "After 30 days", value: "⏸ Not started" },
        { name: "Finance", value: "⏸ $0.00 counted" }
      ],
      memory: {
        banner: "Worth another test, with a longer quiet period and a tighter limit",
        decisionAndReason: "Held. The fixed setup stayed, and no saving was counted.",
        expectedFinance: "Nothing to compare. The short test had no forecast.",
        expectedEng: "The response limit went from 350 to 250 ms. One extra copy stayed on after the rush.",
        whatChanged: "The next test has a longer quiet period and the tighter limit.",
        revisitWhen: "A test of several hours and a bill show over $2,000 a year after the work. Owner: platform-core."
      },
      chain: [
        { seq: 1, kind: "Data added", actor: "platform-core · 2026-11-28T16:00Z", digest: "sha256:1b4f903e...9d2c" },
        { seq: 2, kind: "Engineering review", actor: "platform-core · 2026-11-29T11:00Z", digest: "sha256:6e8a21f4...3c11" },
        { seq: 3, kind: "Note for next time", actor: "finops-advisory · 2026-12-06T12:10Z", digest: "sha256:aa1904d2...550e" }
      ],
      handoff: "# Automatic checkout copies\n[Fictional example · On hold · No saving counted]\n\n- Next: test several quiet hours against the 250 ms limit, and attach the bill for this service.\n- Do not switch it on until it saves more than the work costs."
    },
    {
      id: "ns-metrics-gap-003",
      filterGroup: "evidence",
      statusText: "⚠ Needs evidence",
      statusClass: "hold",
      title: "Batch workers look idle, but nobody can see their data",
      scope: "northstar-commerce-demo · prod/batch-workers",
      owner: "nobody yet",
      verdict: "Get the data first, then check again. An empty chart is not a reason to switch something off.",
      worth: "Not known. Access was denied, so there is no peak CPU or order data.",
      safe: "Not known. Without data, nobody can say how it behaves at peak.",
      bill: "Not known. No saving counts until the data is back.",
      bars: [
        { label: "Data we could read", pct: 12, valueText: "12% (access denied)", warn: true },
        { label: "Saving counted", pct: 0, valueText: "$0.00", warn: true }
      ],
      gates: [
        { name: "Service at peak", value: "⚠ No data" },
        { name: "Bill data", value: "⚠ Incomplete" },
        { name: "Owner", value: "⚠ Nobody yet" },
        { name: "Finance", value: "⚠ $0.00 counted" }
      ],
      memory: {
        banner: "Nothing to compare yet",
        decisionAndReason: "8 December: held. The monitoring account was refused access during the busiest hours.",
        expectedFinance: "No estimate. Waste cannot be measured without knowing the use.",
        expectedEng: "Give read-only monitoring access and collect 7 days, including the peak.",
        whatChanged: "Nothing yet. There is no starting point to compare with.",
        revisitWhen: "The data is back and a team owns this service."
      },
      chain: [
        { seq: 1, kind: "Data added", actor: "export-scanner · 2026-12-08T09:30Z", digest: "sha256:3c9a712b...110f" },
        { seq: 2, kind: "Asked for help", actor: "finops-advisory · 2026-12-08T10:05Z", digest: "sha256:884c12ea...441b" }
      ],
      handoff: "# Batch workers that look idle\n[Fictional example · Needs evidence]\n\n- Found: access to the monitoring data was denied, so CPU looked like zero.\n- Next: give read-only monitoring access and name an owner."
    },
    {
      id: "ns-catalog-pool-004",
      filterGroup: "hold",
      statusText: "⏸ Check before you build",
      statusClass: "wait",
      title: "New pool of 100 machines with large boot disks",
      scope: "northstar-commerce-demo · terraform/catalog-pool",
      owner: "platform-core",
      verdict: "Change the disks before the machines exist. A smaller, newer disk type costs less, if the workload fits on it.",
      worth: "Likely. About $644 a month never gets spent, or $6,824 in the first year after the work. An estimate, not a proven saving.",
      safe: "Not checked yet. Measure how much disk space similar machines use at peak first.",
      bill: "No bill yet. The machines do not exist.",
      bars: [
        { label: "Planned disks", pct: 100, valueText: "$1,000 a month", warn: true },
        { label: "Suggested disks", pct: 35.6, valueText: "$356 a month", warn: false }
      ],
      gates: [
        { name: "Machines and disks", value: "✓ Work together" },
        { name: "Disk space at peak", value: "⏸ Not measured" },
        { name: "Commitment", value: "⏸ Wait until use is steady" },
        { name: "Kind of saving", value: "Money not spent" }
      ],
      memory: null,
      chain: [
        { seq: 1, kind: "Settings checked", actor: "platform-core · 2026-12-10T15:12Z", digest: "sha256:d45e901a...228c" }
      ],
      handoff: "# New pool with large boot disks\n[Fictional example · Estimate, not a proven saving]\n\n- Planned: 100 machines with 100 GiB disks.\n- Suggested: a smaller, newer disk type, once peak disk use is measured.\n- Wait with any 1-year or 3-year commitment until use is steady."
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
    document.getElementById("brief-owner").textContent = `Owner: ${rec.owner} · Covers: ${rec.scope}`;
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
        : (state.lens === "fin" ? rec.memory.expectedFinance : `${rec.memory.expectedFinance} ${rec.memory.expectedEng}`);
      [
        ["1. Decision and reason", rec.memory.decisionAndReason],
        ["2. Expected and actual", expectedText],
        ["3. What changed", rec.memory.whatChanged],
        ["4. Look again when", rec.memory.revisitWhen]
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
        () => { status.textContent = "Summary copied."; },
        () => { status.textContent = "Your browser blocked the copy. Select the text above instead."; }
      );
    } else {
      status.textContent = "Select the text above to copy it.";
    }
  });

  document.getElementById("csv-input").addEventListener("change", (evt) => {
    const file = evt.target.files && evt.target.files[0];
    const status = document.getElementById("csv-status");
    if (!file) return;
    if (file.size > 4096) {
      status.textContent = "This file is too large. Use a CSV with one row, under 4 KB.";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result || "").trim().split(/\r?\n/);
      const hdr = (lines[0] || "").trim();
      if (hdr !== "prior_verified,current_verified,prior_usd,current_usd" || lines.length !== 2) {
        status.textContent = "The first line must be prior_verified,current_verified,prior_usd,current_usd, followed by one row.";
        return;
      }
      const cols = lines[1].split(",").map((s) => Number(s.trim()));
      if (cols.length !== 4 || cols.some((n) => !Number.isFinite(n)) || cols[0] <= 0 || cols[1] <= 0 || cols[2] < 0 || cols[3] < 0) {
        status.textContent = "The row needs four numbers.";
        return;
      }
      const [pVer, cVer, pUsd, cUsd] = cols;
      const pRate = (pUsd / pVer) * 1000;
      const cRate = (cUsd / cVer) * 1000;
      const diffMatched = (pRate - cRate) * (cVer / 1000);
      const customRec = {
        id: "browser-csv-draft-001",
        filterGroup: "evidence",
        statusText: "⚠ Needs evidence",
        statusClass: "hold",
        title: "Your own four totals",
        scope: "this browser tab only",
        owner: "nobody yet",
        verdict: "Four totals are a start. Service checks, dates and the bill for both periods are needed before any saving counts.",
        worth: `At the same number of orders, the difference is $${diffMatched.toFixed(2)}. Four totals cannot show what caused it.`,
        safe: "Not known. The file has no response times and no lost or double orders.",
        bill: `Per 1,000 orders: $${pRate.toFixed(2)} before, $${cRate.toFixed(2)} now. Before credits.`,
        bars: [
          { label: "Before, per 1,000 orders", pct: 100, valueText: `$${pRate.toFixed(2)}`, warn: false },
          { label: "Now, per 1,000 orders", pct: pRate > 0 ? Math.min(100, (cRate / pRate) * 100) : 0, valueText: `$${cRate.toFixed(2)}`, warn: cRate > pRate }
        ],
        gates: [
          { name: "Service at peak", value: "⚠ Not in the file" },
          { name: "Bill data", value: "⚠ Totals only" },
          { name: "Approval", value: "⚠ None yet" },
          { name: "Finance", value: "⚠ $0.00 counted" }
        ],
        memory: null,
        chain: [{ seq: 1, kind: "Totals added", actor: "you · stays in this tab", digest: "not saved" }],
        handoff: `# Your own four totals\n- Before: ${pVer} orders, $${pUsd}\n- Now: ${cVer} orders, $${cUsd}\n- Still missing: response times, lost or double orders, dates and an approval.`
      };
      state.records = [customRec, ...FICTIONAL_RECORDS];
      state.filter = "all";
      state.selectedId = customRec.id;
      document.querySelectorAll(".pill-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === "all")));
      status.textContent = "Your totals are loaded in this tab only. Nothing was uploaded.";
      renderQueue();
      renderDetail();
    };
    reader.readAsText(file);
  });

  renderQueue();
  renderDetail();
})();
