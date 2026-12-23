const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { analyzeGkeExport, GKE_SAMPLE_RISKY, GKE_SAMPLE_CLEAN } = require('../gke-check.js');

test('risky GKE sample flags all six enterprise traps plus pinned pool', () => {
  const res = analyzeGkeExport(JSON.stringify(GKE_SAMPLE_RISKY));
  const rules = res.findings.map(f => f.rule);
  assert.ok(rules.includes('VP-RULE-002'), 'Hyperdisk unpinned');
  assert.ok(rules.includes('VP-RULE-003'), 'Pinned pool');
  assert.ok(rules.includes('PREVENT-DAEMONSET-TAX-016'), 'Small-node DaemonSet tax');
  assert.ok(rules.includes('PREVENT-AUTOSCALER-PDB'), 'BALANCED + blocking PDB');
  assert.ok(rules.includes('PREVENT-CROSS-ZONE-006'), 'Missing PreferSameZone');
  assert.ok(rules.includes('PREVENT-LB-SPRAWL-012'), '7 LB rules');
  assert.ok(rules.includes('PREVENT-CLOUDSQL-HA-015'), 'Non-prod Cloud SQL HA 2x');
  assert.equal(res.flagCount, 7);
});

test('clean GKE sample passes with zero traps flagged', () => {
  const res = analyzeGkeExport(JSON.stringify(GKE_SAMPLE_CLEAN));
  assert.equal(res.flagCount, 0);
  assert.equal(res.findings[0].rule, 'ALL-CLEAR');
});

test('<=5 LoadBalancer Services warn not to chase a new LB tier', () => {
  const raw = {
    items: [1, 2, 3].map(i => ({ kind: 'Service', metadata: { name: 'lb-' + i }, spec: { type: 'LoadBalancer', trafficDistribution: 'PreferSameZone' } })),
  };
  const res = analyzeGkeExport(JSON.stringify(raw));
  assert.equal(res.flagCount, 0);
  assert.equal(res.findings[0].status, 'info');
  assert.match(res.findings[0].title, /do not chase/i);
});

test('a pool with autoscaling off is flagged the way Google exports it', () => {
  for (const extra of [{ autoscaling: {} }, {}]) {
    const res = analyzeGkeExport(JSON.stringify({ nodePools: [{ name: 'fixed', initialNodeCount: 3, config: { machineType: 'e2-standard-8' }, ...extra }] }));
    assert.deepEqual(res.findings.map(f => f.rule), ['VP-RULE-003']);
  }
  const scaling = analyzeGkeExport(JSON.stringify({ nodePools: [{ name: 'ok', initialNodeCount: 1, config: { machineType: 'e2-standard-8' }, autoscaling: { enabled: true, minNodeCount: 1, maxNodeCount: 6 } }] }));
  assert.equal(scaling.flagCount, 0);
});

test('single-zone clusters get no cross-zone warning', () => {
  const svc = { kind: 'Service', metadata: { name: 'a' }, spec: { type: 'ClusterIP' } };
  const rules = (locations) => analyzeGkeExport(JSON.stringify({ cluster: { locations }, items: [svc] })).findings.map(f => f.rule);
  assert.ok(!rules(['z-a']).includes('PREVENT-CROSS-ZONE-006'));
  assert.ok(rules(['z-a', 'z-b']).includes('PREVENT-CROSS-ZONE-006'));
});

test('Cloud SQL is read from a real gcloud export; production is left alone', () => {
  const db = (name, userLabels) => analyzeGkeExport(JSON.stringify({ cloud_sql_instances: [{ name, settings: { availabilityType: 'REGIONAL', userLabels } }] })).flagCount;
  assert.equal(db('orders-staging'), 1);
  assert.equal(db('orders', { env: 'test' }), 1);
  assert.equal(db('orders-prod'), 0);
  assert.equal(db('latest-orders'), 0);
  assert.equal(db('test-orders', { env: 'prod' }), 0);
});

test('no internal lab run IDs reach the visitor', () => {
  const src = fs.readFileSync(__dirname + '/../gke-check.js', 'utf8');
  assert.doesNotMatch(src, /\bp\d_\d\b/);
});

test('rejects invalid JSON, oversized input, and empty exports', () => {
  assert.throws(() => analyzeGkeExport('not-json'), /Could not parse JSON/);
  assert.throws(() => analyzeGkeExport('{}'), /No GKE node pools/);
  assert.throws(() => analyzeGkeExport('x'.repeat(270000)), /256 KB/);
});

test('masks email/IP/project-URI-like names instead of reflecting them', () => {
  const raw = {
    nodePools: [{ name: 'admin@bank.com', config: { diskType: 'hyperdisk-balanced', diskSizeGb: 50 } }],
  };
  const res = analyzeGkeExport(JSON.stringify(raw));
  assert.ok(!JSON.stringify(res).includes('admin@bank.com'));
  assert.match(res.findings[0].title, /pool-1/);
});

test('gke-check.js has zero network APIs, storage, or innerHTML', () => {
  const src = fs.readFileSync(__dirname + '/../gke-check.js', 'utf8');
  assert.doesNotMatch(src, /fetch\(|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|\.innerHTML/);
});
