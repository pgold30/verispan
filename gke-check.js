'use strict';

// Browser-only GKE Export Quick Check (zero network, zero external deps, zero innerHTML).
// Accepts redacted JSON from:
//   - gcloud container node-pools list --cluster=<NAME> --format=json
//   - gcloud container clusters describe <NAME> --format=json
//   - kubectl get deploy,svc,pdb -o json
//   - or a combined wrapper { "cluster": ..., "nodePools": [...], "items": [...] }

const MAX_GKE_CHARS = 262144; // 256 KiB local guard

function flattenObjects(raw) {
  const nodePools = [];
  const items = [];
  let autoscalingProfile = null;
  let clusterLocations = 0;

  if (!raw || typeof raw !== 'object') return { nodePools, items, autoscalingProfile, clusterLocations };

  const inspectCluster = (c) => {
    if (!c || typeof c !== 'object') return;
    const prof = c.autoscaling && c.autoscaling.autoscalingProfile;
    if (typeof prof === 'string') autoscalingProfile = prof.toUpperCase();
    if (Array.isArray(c.locations)) clusterLocations = Math.max(clusterLocations, c.locations.length);
    if (Array.isArray(c.nodePools)) {
      for (const np of c.nodePools) if (np && typeof np === 'object') nodePools.push(np);
    }
  };

  if (Array.isArray(raw)) {
    for (const el of raw) {
      if (!el || typeof el !== 'object') continue;
      if (el.kind && el.metadata) items.push(el);
      else if (el.config && (el.autoscaling || el.initialNodeCount != null || el.name)) nodePools.push(el);
      else if (el.nodePools || el.currentNodeCount != null) inspectCluster(el);
    }
  } else {
    inspectCluster(raw);
    if (raw.cluster && typeof raw.cluster === 'object') inspectCluster(raw.cluster);
    if (Array.isArray(raw.nodePools)) {
      for (const np of raw.nodePools) if (np && typeof np === 'object' && !nodePools.includes(np)) nodePools.push(np);
    }
    if (Array.isArray(raw.items)) {
      for (const it of raw.items) if (it && typeof it === 'object') items.push(it);
    }
    if (raw.kind && raw.metadata) items.push(raw);
    if (raw.config && (raw.autoscaling || raw.initialNodeCount != null)) nodePools.push(raw);
  }

  const cloudSqlInstances = [];
  if (Array.isArray(raw.cloud_sql_instances)) {
    for (const db of raw.cloud_sql_instances) if (db && typeof db === 'object') cloudSqlInstances.push(db);
  }
  if (Array.isArray(raw.cloudSqlInstances)) {
    for (const db of raw.cloudSqlInstances) if (db && typeof db === 'object') cloudSqlInstances.push(db);
  }

  return { nodePools, items, autoscalingProfile, clusterLocations, cloudSqlInstances };
}

function safeName(raw, fallback) {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  // Avoid reflecting emails, IPs, tokens or long strings back into UI
  if (/@|\d{1,3}(?:\.\d{1,3}){3}|ya29\.|AIza|projects\//.test(s)) return fallback;
  return s.slice(0, 48);
}

function analyzeGkeExport(text) {
  if (typeof text !== 'string' || !text.trim()) throw Error('Paste a redacted JSON export or click a sample button.');
  if (text.length > MAX_GKE_CHARS) throw Error('Keep pasted JSON under 256 KB. Export one namespace or cluster config only.');

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Error('Could not parse JSON. Use `--format=json` (gcloud) or `-o json` (kubectl). YAML is not parsed offline to keep zero external libraries.');
  }

  const { nodePools, items, autoscalingProfile, clusterLocations, cloudSqlInstances } = flattenObjects(parsed);
  if (!nodePools.length && !items.length && !autoscalingProfile && !cloudSqlInstances.length) {
    throw Error('No GKE node pools, cluster autoscaling config, Services, Deployments, PDBs, or Cloud SQL instances found in that JSON.');
  }

  const findings = [];
  let hyperdiskIssues = 0;
  let pdbBlocking = [];
  let pinnedPools = 0;
  let lbServices = [];
  let missingTrafficDist = [];

  // 1. Hyperdisk Balanced IOPS/Throughput pinning + pinned minimums
  for (let i = 0; i < nodePools.length; i++) {
    const np = nodePools[i];
    const name = safeName(np.name, 'pool-' + (i + 1));
    const cfg = np.config || {};
    const diskType = String(cfg.diskType || '').toLowerCase();
    const diskSize = Number(cfg.diskSizeGb || 0);
    const iops = cfg.provisionedIops != null ? Number(cfg.provisionedIops) : null;
    const tput = cfg.provisionedThroughput != null ? Number(cfg.provisionedThroughput) : null;

    if (diskType === 'hyperdisk-balanced') {
      const unpinned = iops === null || tput === null || !Number.isFinite(iops) || !Number.isFinite(tput);
      const aboveFree = (iops !== null && iops > 3000) || (tput !== null && tput > 140);
      if (unpinned || aboveFree) {
        hyperdiskIssues++;
        findings.push({
          rule: 'VP-RULE-002',
          status: 'flag',
          title: 'Default disk performance adds fees on ' + name,
          detail: unpinned
            ? 'Disk size ' + (diskSize || '?') + ' GiB hyperdisk-balanced runs on default performance settings. In our lab the defaults cut a 60% boot-disk saving to 15%, and correcting them brought it back to 60% on the bill.'
            : 'Provisioned ' + iops + ' IOPS / ' + tput + ' MB/s is above what the disk price includes, so the extra is billed separately.',
          next: 'how much disk performance the workload needs, and which disk fees are on your bill today.',
        });
      }
    }

    const asc = np.autoscaling || {};
    const minN = asc.totalMinNodeCount != null ? Number(asc.totalMinNodeCount) : (asc.minNodeCount != null ? Number(asc.minNodeCount) : null);
    const maxN = asc.totalMaxNodeCount != null ? Number(asc.totalMaxNodeCount) : (asc.maxNodeCount != null ? Number(asc.maxNodeCount) : null);
    // Google omits false values: a pool with autoscaling off comes back as `autoscaling: {}` or without the field.
    const autoscalerOff = asc.enabled !== true && ('autoscaling' in np || np.initialNodeCount != null) && !(minN !== null && maxN !== null);
    const fixedPool = asc.enabled === false || autoscalerOff || (minN !== null && maxN !== null && minN >= maxN && minN > 0);
    if (fixedPool) {
      pinnedPools++;
      findings.push({
        rule: 'VP-RULE-003',
        status: 'flag',
        title: 'Node pool ' + name + ' cannot shrink',
        detail: asc.enabled === false || autoscalerOff
          ? 'Autoscaling is off on this pool. Smaller pods free up room, but the bill stays the same until there are fewer machines.'
          : 'The minimum (' + minN + ') is as high as the maximum (' + maxN + '). Smaller pods free up room, but the same machines stay on the bill.',
        next: 'how many machines rush hour really needs.',
      });
    }

    // 5. DaemonSet tax on small nodes (<=2 vCPU, >=4 nodes)
    const mType = String(cfg.machineType || '').toLowerCase();
    const mParts = mType.split('-');
    const vcpu = mParts.length >= 3 && /^\d+$/.test(mParts[mParts.length - 1]) ? Number(mParts[mParts.length - 1]) : 0;
    const nodeCount = Math.max(Number(np.initialNodeCount || 0), maxN || 0, minN || 0);
    if (vcpu > 0 && vcpu <= 2 && nodeCount >= 4) {
      findings.push({
        rule: 'PREVENT-DAEMONSET-TAX-016',
        status: 'flag',
        title: 'High overhead on small machines in ' + name + ' (' + nodeCount + '× ' + mType + ')',
        detail: 'In our lab, eight 2-CPU machines lost 39.66% of CPU to system pods. Two 8-CPU machines lost 12.21% and had room for 55 worker pods instead of 35.',
        next: 'whether fewer machines would still survive losing one.',
      });
    }
  }

  // Inspect K8s objects
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const kind = String(it.kind || '');
    const meta = it.metadata || {};
    const spec = it.spec || {};
    const name = safeName(meta.name, 'obj-' + (i + 1));

    if (kind === 'PodDisruptionBudget') {
      const minA = spec.minAvailable;
      const maxU = spec.maxUnavailable;
      if (maxU === 0 || maxU === '0' || maxU === '0%' || minA === '100%') {
        pdbBlocking.push(name);
      }
    } else if (kind === 'Service') {
      const svcType = String(spec.type || 'ClusterIP');
      if (svcType === 'LoadBalancer') lbServices.push(name);
      const td = spec.trafficDistribution;
      if (svcType !== 'ExternalName' && td !== 'PreferSameZone' && td !== 'PreferClose') {
        missingTrafficDist.push(name);
      }
    }
  }

  // 2. balanced autoscaler + blocking PDB
  if (pdbBlocking.length > 0 || autoscalingProfile === 'BALANCED') {
    const detailParts = [];
    if (autoscalingProfile === 'BALANCED') detailParts.push('The cluster uses the default autoscaler profile, which removes idle machines slowly. In our longer lab test, a different setting used about 9% fewer machine-minutes in three of four matched pairs, and 19% in the fourth.');
    if (pdbBlocking.length > 0) detailParts.push('Blocking PDB(s): ' + pdbBlocking.slice(0, 4).join(', ') + (pdbBlocking.length > 4 ? '…' : '') + ' (0 disruptions allowed). This can stop the autoscaler from removing a machine if the protected pods are spread out. It did not in our lab, where they shared one machine.');
    findings.push({
      rule: 'PREVENT-AUTOSCALER-PDB',
      status: 'flag',
      title: pdbBlocking.length > 0 ? 'A strict disruption rule may keep idle machines' : 'Default autoscaler profile scales down slowly',
      detail: detailParts.join(' '),
      next: pdbBlocking.length > 0
        ? 'which workloads really need zero disruptions.'
        : 'whether the service stays healthy at peak when idle machines go sooner.',
    });
  }

  // 3. Cross-zone trafficDistribution
  if (missingTrafficDist.length > 0 && clusterLocations !== 1) {
    findings.push({
      rule: 'PREVENT-CROSS-ZONE-006',
      status: 'flag',
      title: missingTrafficDist.length + ' Service(s) may send traffic between zones',
      detail: 'Sample: ' + missingTrafficDist.slice(0, 4).join(', ') + (missingTrafficDist.length > 4 ? '…' : '') + '. Nothing keeps calls local' + (clusterLocations > 1 ? ' across ' + clusterLocations + ' zones' : '') + ', so internal traffic can cross zones and add transfer charges.',
      next: 'how much traffic really crosses zones, and what happens if one zone fails.',
    });
  }

  // 4. LB 5-rule tier trap
  if (lbServices.length > 0) {
    if (lbServices.length <= 5) {
      findings.push({
        rule: 'PREVENT-LB-SPRAWL-012',
        status: 'info',
        title: lbServices.length + ' LoadBalancer Service(s): do not chase a new LB tier',
        detail: 'Regional Load Balancers charge a flat base tier covering the first 5 forwarding rules (~$18.25/mo). Consolidating ≤5 rules onto a brand-new Gateway adds a duplicate base fee instead of saving money.',
        next: 'whether you already run a shared gateway.',
      });
    } else {
      const extra = lbServices.length - 5;
      findings.push({
        rule: 'PREVENT-LB-SPRAWL-012',
        status: 'flag',
        title: lbServices.length + ' load balancers, but only ' + extra + ' would leave the bill',
        detail: 'The first five rules share one flat fee. Each one after that costs about $7.30 a month, so check the work is worth it first.',
        next: 'whether the engineering time costs more than it saves.',
      });
    }
  }

  // 6. Non-prod Cloud SQL REGIONAL HA (2x the zonal unit rate in our lab)
  for (let i = 0; i < cloudSqlInstances.length; i++) {
    const db = cloudSqlInstances[i];
    const dbName = safeName(db.name, 'cloudsql-' + (i + 1));
    const avail = String(db.availabilityType || db.availability_type || (db.settings && db.settings.availabilityType) || '').toUpperCase();
    const labels = (db.settings && db.settings.userLabels) || {};
    const envTier = String(db.environment || labels.env || labels.environment || '').toLowerCase();
    const nonProd = envTier
      ? ['dev', 'development', 'staging', 'stage', 'test', 'qa', 'nonprod', 'non-prod', 'sandbox'].includes(envTier)
      : /(^|[-_])(dev|staging|stage|test|qa|nonprod|sandbox)([-_]|$)/i.test(String(db.name || ''));
    if (avail === 'REGIONAL' && nonProd) {
      findings.push({
        rule: 'PREVENT-CLOUDSQL-HA-015',
        status: 'flag',
        title: 'Test database ' + dbName + ' pays double for high availability',
        detail: 'In our lab, regional high availability billed at twice the single-zone rate for CPU, memory and storage. Keep it only where automatic failover is needed.',
        next: 'whether anyone relies on automatic failover here.',
      });
    }
  }

  if (!findings.length) {
    findings.push({
      rule: 'ALL-CLEAR',
      status: 'ok',
      title: 'None of the seven traps found',
      detail: 'Checked ' + nodePools.length + ' node pool(s), ' + items.length + ' Kubernetes object(s), and ' + cloudSqlInstances.length + ' Cloud SQL instance(s). Before approving any change, still check the bill, credits and service at peak.',
      next: '',
    });
  }

  return {
    nodePoolCount: nodePools.length,
    objectCount: items.length,
    flagCount: findings.filter(f => f.status === 'flag').length,
    findings: orderFindings(findings),
  };
}

// Flags before notes, one finding per trap before repeats, so the first three cards show different problems.
const RULE_ORDER = ['VP-RULE-003', 'VP-RULE-002', 'PREVENT-CLOUDSQL-HA-015', 'PREVENT-AUTOSCALER-PDB', 'PREVENT-DAEMONSET-TAX-016', 'PREVENT-CROSS-ZONE-006', 'PREVENT-LB-SPRAWL-012'];
function orderFindings(findings) {
  const seen = {};
  return findings
    .map((f) => {
      seen[f.rule] = (seen[f.rule] || 0) + 1;
      return { f, key: [f.status === 'flag' ? 0 : 1, seen[f.rule], RULE_ORDER.indexOf(f.rule)] };
    })
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2])
    .map((x) => x.f);
}

const GKE_SAMPLE_RISKY = {
  cluster: {
    locations: ['us-central1-a', 'us-central1-b', 'us-central1-c'],
    autoscaling: { autoscalingProfile: 'BALANCED' },
  },
  nodePools: [
    {
      name: 'payments-pool',
      config: { machineType: 'e2-standard-2', diskType: 'hyperdisk-balanced', diskSizeGb: 50 },
      autoscaling: { enabled: true, totalMinNodeCount: 4, totalMaxNodeCount: 4 },
    },
  ],
  cloud_sql_instances: [
    { name: 'staging-orders-pg', availability_type: 'REGIONAL', environment: 'staging' },
  ],
  items: [
    { kind: 'PodDisruptionBudget', metadata: { name: 'checkout-pdb' }, spec: { maxUnavailable: 0 } },
    { kind: 'Service', metadata: { name: 'catalog-internal' }, spec: { type: 'ClusterIP' } },
    ...Array.from({ length: 7 }, (_, i) => ({ kind: 'Service', metadata: { name: 'svc-lb-' + (i + 1) }, spec: { type: 'LoadBalancer' } })),
  ],
};

const GKE_SAMPLE_CLEAN = {
  cluster: {
    locations: ['us-central1-a'],
  },
  nodePools: [
    {
      name: 'app-pool',
      config: { machineType: 'n2-standard-4', diskType: 'pd-balanced', diskSizeGb: 50 },
      autoscaling: { enabled: true, totalMinNodeCount: 1, totalMaxNodeCount: 6 },
    },
  ],
  items: [
    { kind: 'PodDisruptionBudget', metadata: { name: 'app-pdb' }, spec: { maxUnavailable: 1 } },
    { kind: 'Service', metadata: { name: 'catalog-internal' }, spec: { type: 'ClusterIP' } },
  ],
};

if (typeof module !== 'undefined') module.exports = { analyzeGkeExport, GKE_SAMPLE_RISKY, GKE_SAMPLE_CLEAN };

if (typeof document !== 'undefined') {
  const byId = (id) => document.getElementById(id);
  const FIRST_CARDS = 3;
  function renderGke(result) {
    const out = byId('gke-results');
    if (!out) return;
    while (out.firstChild) out.removeChild(out.firstChild);

    const summary = document.createElement('p');
    summary.className = 'gke-summary';
    summary.textContent = (result.sample ? 'Sample result: ' : '') + (result.flagCount === 1 ? '1 thing' : result.flagCount + ' things') + ' to check across ' + result.nodePoolCount + ' node pool(s) and ' + result.objectCount + ' Kubernetes object(s).';
    out.appendChild(summary);

    const cardFor = (f) => {
      const card = document.createElement('article');
      card.className = 'gke-card is-' + f.status;

      const head = document.createElement('div');
      head.className = 'gke-card-head';
      const rule = document.createElement('span');
      rule.className = 'gke-rule';
      rule.textContent = f.rule;
      const badge = document.createElement('span');
      badge.className = 'gke-badge ' + f.status;
      badge.textContent = f.status === 'flag' ? 'Check this' : (f.status === 'ok' ? 'Passed' : 'Leave it');
      head.appendChild(rule);
      head.appendChild(badge);
      card.appendChild(head);

      const h3 = document.createElement('h3');
      h3.textContent = f.title;
      card.appendChild(h3);

      const p = document.createElement('p');
      p.textContent = f.detail;
      card.appendChild(p);

      if (f.next) {
        const next = document.createElement('p');
        next.className = 'gke-next-step';
        const label = document.createElement('b');
        label.textContent = 'Find out first: ';
        next.appendChild(label);
        next.appendChild(document.createTextNode(f.next));
        card.appendChild(next);
      }
      return card;
    };

    const rest = result.findings.slice(FIRST_CARDS);
    for (const f of result.findings.slice(0, FIRST_CARDS)) out.appendChild(cardFor(f));
    if (rest.length) {
      const more = document.createElement('details');
      more.className = 'gke-more';
      const label = document.createElement('summary');
      label.textContent = 'Show ' + rest.length + ' more';
      more.appendChild(label);
      for (const f of rest) more.appendChild(cardFor(f));
      out.appendChild(more);
    }
    byId('gke-next-title').textContent = result.flagCount ? 'Want the fix for one of these?' : 'Want a second look?';
    out.hidden = false;
    byId('gke-next').hidden = false;
    out.focus({ preventScroll: true });
    out.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function runCheck(sample) {
    const errEl = byId('gke-error');
    const out = byId('gke-results');
    try {
      const res = analyzeGkeExport(byId('gke-input').value);
      errEl.hidden = true;
      res.sample = sample === true;
      renderGke(res);
    } catch (e) {
      errEl.textContent = e.message;
      errEl.hidden = false;
      if (out) out.hidden = true;
      byId('gke-next').hidden = true;
    }
  }

  const btnRun = byId('gke-run');
  if (btnRun) btnRun.onclick = () => runCheck();
  const btnRisky = byId('gke-sample-risky');
  if (btnRisky) btnRisky.onclick = () => { byId('gke-input').value = JSON.stringify(GKE_SAMPLE_RISKY, null, 2); runCheck(true); };
  const btnClean = byId('gke-sample-clean');
  if (btnClean) btnClean.onclick = () => { byId('gke-input').value = JSON.stringify(GKE_SAMPLE_CLEAN, null, 2); runCheck(true); };
  const btnClear = byId('gke-clear');
  if (btnClear) btnClear.onclick = () => { byId('gke-input').value = ''; byId('gke-error').hidden = true; byId('gke-results').hidden = true; byId('gke-next').hidden = true; };
  const btnCopyK = byId('copy-kubectl');
  if (btnCopyK) btnCopyK.onclick = async () => {
    try { await navigator.clipboard.writeText(byId('kubectl-cmd').textContent.trim()); byId('copy-kubectl-note').textContent = 'Copied.'; }
    catch { byId('copy-kubectl-note').textContent = 'Select and copy manually.'; }
  };

  // Mode tabs inside assessment.html
  const tabGke = byId('tab-gke');
  const tabUnit = byId('tab-unit');
  const paneGke = byId('pane-gke');
  const paneUnit = byId('pane-unit');
  function selectMode(mode) {
    const isGke = mode === 'gke';
    tabGke.setAttribute('aria-pressed', String(isGke));
    tabUnit.setAttribute('aria-pressed', String(!isGke));
    paneGke.hidden = !isGke;
    paneUnit.hidden = isGke;
  }
  if (tabGke && tabUnit) {
    tabGke.onclick = () => selectMode('gke');
    tabUnit.onclick = () => selectMode('unit');
    selectMode('gke');
  }
}
