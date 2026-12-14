'use strict';
// #166 — startup sequencing: cloud auto-load vs the cloud button, dead UI during load,
// the overrides-vs-analyse race, and the stale "last cloud save may be incomplete" banner.

const { load, tick } = require('./startup-sequencing-loader');

const COLLECTION = [{ name: 'Pikachu' }, { name: 'Eevee' }, { name: 'Ditto' }];
const OVERRIDES = [{ pokemon_index: 'k0', is_shiny: true }];

// Route-by-path supabaseFetch mock. Each handler may return a value or a promise.
function fetchMock({ collection = () => COLLECTION, overrides = () => OVERRIDES, sessions = () => [], log = [] } = {}) {
  const fn = async (method, p, body) => {
    log.push({ method, path: p, body });
    if (p.startsWith('pokemon_collection')) {
      const offset = Number((p.match(/offset=(\d+)/) || [])[1] || 0);
      return offset === 0 ? collection() : [];
    }
    if (p.startsWith('pokemon_overrides')) {
      const offset = Number((p.match(/offset=(\d+)/) || [])[1] || 0);
      return offset === 0 ? overrides() : [];
    }
    if (p.startsWith('sync_sessions')) return method === 'GET' ? sessions(p) : {};
    return {};
  };
  fn.log = log;
  return fn;
}

// processCloudRows finishes on two chained timers (scaled to ~0 ms here).
async function settle() { for (let i = 0; i < 6; i++) await tick(10); }

describe('#166 handleCloudLoad / handleFile — no concurrent loads', () => {
  it('handleCloudLoad is a no-op while a load is in progress', async () => {
    const supabaseFetch = fetchMock();
    const { api } = load({ supabaseFetch });
    api.setLoadInProgress(true);
    await api.handleCloudLoad();
    expect(supabaseFetch.log).toHaveLength(0);
    expect(api.isLoading()).toBe(true);
  });

  it('handleFile returns early while a load is in progress (never reads the file)', () => {
    const { api } = load({ supabaseFetch: fetchMock() });
    api.setLoadInProgress(true);
    // FileReader does not exist in Node — reaching it would throw.
    expect(() => api.handleFile({ name: 'x.csv', size: 10 })).not.toThrow();
  });

  it('import controls show a disabled-with-reason state while loading, and recover after', () => {
    const { api, el } = load({ supabaseFetch: fetchMock() });
    api.setLoadInProgress(true);
    expect(el('loadNewCsvBtn').disabled).toBe(true);
    expect(el('loadNewCsvBtn').title).toMatch(/Loading your collection/);
    expect(el('tryOwnBtn').disabled).toBe(true);
    expect(el('cloudLoadBtn').disabled).toBe(true);
    expect(el('fileInput').disabled).toBe(true);
    api.setLoadInProgress(false);
    expect(el('loadNewCsvBtn').disabled).toBe(false);
    expect(el('loadNewCsvBtn').title).toBe('Load new CSV');
    expect(el('fileInput').disabled).toBe(false);
  });
});

describe('#166 startup UI states', () => {
  it('during the load: loading state shown, drop zone and cloud button hidden', async () => {
    let seen;
    const { api, el } = load({
      supabaseFetch: fetchMock({
        collection: () => {
          seen = {
            upload: el('upload-section').style.display,
            loading: el('loading-section').style.display,
            btn: el('cloudLoadBtn').style.display,
            msg: el('loading-msg').textContent,
          };
          return COLLECTION;
        },
      }),
    });
    api.setLoadInProgress(false);
    await api.loadFromCloud();
    await settle();
    expect(seen).toEqual({ upload: 'none', loading: 'block', btn: 'none', msg: expect.stringMatching(/LOADING YOUR COLLECTION FROM CLOUD/) });
    expect(el('dashboard').style.display).toBe('block');
    expect(el('cloud-load-status').textContent).toBe('');
  });

  it('a failed load shows the import screen with the cloud button as Retry', async () => {
    const { api, el } = load({ supabaseFetch: fetchMock({ collection: () => null }) });
    api.setLoadInProgress(false);
    await api.loadFromCloud();
    expect(el('upload-section').style.display).toBe('');
    expect(el('loading-section').style.display).toBe('none');
    expect(el('cloudLoadBtn').style.display).toBe('inline-block');
    expect(el('cloud-load-status').textContent).toMatch(/retry/i);
    expect(api.isLoading()).toBe(false);
  });

  it('an empty cloud shows the plain import screen (no Retry button)', async () => {
    const { api, el } = load({ supabaseFetch: fetchMock({ collection: () => [] }) });
    api.setLoadInProgress(false);
    await api.loadFromCloud();
    expect(el('upload-section').style.display).toBe('');
    expect(el('cloudLoadBtn').style.display).toBe('none');
    expect(el('cloud-load-status').textContent).toBe('');
  });

  it('loadOverrides never writes the cloud button or the load status line', async () => {
    const { api, el } = load({ supabaseFetch: fetchMock() });
    el('cloud-load-status').textContent = 'sentinel';
    el('cloudLoadBtn').style.display = 'none';
    await api.loadOverrides();
    expect(el('cloud-load-status').textContent).toBe('sentinel');
    expect(el('cloudLoadBtn').style.display).toBe('none');
  });
});

describe('#166 boot order — analyse() sees the overrides', () => {
  it('waits for a slow in-flight overrides load before analysing', async () => {
    let release;
    const gate = new Promise(r => { release = r; });
    const supabaseFetch = fetchMock({ overrides: async () => { await gate; return OVERRIDES; } });
    const { api, calls } = load({ supabaseFetch });
    api.setLoadInProgress(false);
    const p = api.loadFromCloud();
    await tick(2);                       // collection has arrived; overrides still pending
    expect(calls.analyse).toHaveLength(0);
    release();
    await p;
    await settle();
    expect(calls.analyse).toHaveLength(1);
    expect(calls.analyse[0].overrides).toBe(1);
  });

  it('re-runs analyse() when overrides arrive after the (capped) wait', async () => {
    let release;
    const gate = new Promise(r => { release = r; });
    // Overrides take longer than the 10 s cap (scaled to 10 ms here).
    const supabaseFetch = fetchMock({ overrides: async () => { await gate; return OVERRIDES; } });
    const { api, calls } = load({ supabaseFetch });
    api.setLoadInProgress(false);
    await api.loadFromCloud();
    await settle();
    expect(calls.analyse).toHaveLength(1);
    expect(calls.analyse[0].overrides).toBe(0);
    const renders = calls.applyFilters;
    release();
    await settle();
    expect(calls.analyse).toHaveLength(2);
    expect(calls.analyse[1].overrides).toBe(1);
    expect(calls.applyFilters).toBeGreaterThan(renders);
  });

  it('a later overrides refresh patches in place instead of re-analysing', async () => {
    const { api, calls } = load({ supabaseFetch: fetchMock() });
    api.setLoadInProgress(false);
    await api.loadFromCloud();
    await settle();
    expect(calls.analyse).toHaveLength(1);
    await api.loadOverrides();
    expect(calls.analyse).toHaveLength(1);
  });
});

describe('#166 incomplete-save banner', () => {
  it('clearIncompleteWarningIfHealthy clears a failed session after a healthy load', async () => {
    const supabaseFetch = fetchMock({
      sessions: (p) => (p.includes('status=in.(in_progress,failed)')
        ? [{ id: 7, status: 'failed', total_records: 16902, saved_records: 1000 }] : []),
    });
    const { api } = load({ supabaseFetch });
    await api.clearIncompleteWarningIfHealthy(16500);
    const patch = supabaseFetch.log.find(c => c.method === 'PATCH');
    expect(patch.path).toBe('sync_sessions?id=eq.7');
    expect(patch.body.status).toBe('complete');
  });

  it('does not clear a session when the load is clearly short', async () => {
    const supabaseFetch = fetchMock({
      sessions: () => [{ id: 7, status: 'failed', total_records: 16902, saved_records: 1000 }],
    });
    const { api } = load({ supabaseFetch });
    await api.clearIncompleteWarningIfHealthy(1000);
    expect(supabaseFetch.log.find(c => c.method === 'PATCH')).toBeUndefined();
  });

  it('ignores an old failed session when the latest session is complete', async () => {
    const supabaseFetch = fetchMock({
      sessions: () => [{ id: 9, status: 'complete', total_records: 16902, saved_records: 16902 }],
    });
    const { api, banners } = load({ supabaseFetch });
    await api.checkForIncompleteSave();
    expect(banners).toHaveLength(0);
    // It asks for the latest session of any status, not only failed/in_progress ones.
    expect(supabaseFetch.log[0].path).not.toMatch(/status=/);
  });

  it('skips the banner when the collection just loaded from the cloud is healthy', async () => {
    const big = Array.from({ length: 950 }, (_, i) => ({ name: 'P' + i }));
    const supabaseFetch = fetchMock({
      collection: () => big,
      sessions: () => [{ id: 3, status: 'failed', total_records: 1000, saved_records: 100 }],
    });
    const { api, banners } = load({ supabaseFetch });
    api.setLoadInProgress(false);
    await api.loadFromCloud();
    await api.checkForIncompleteSave();
    expect(banners).toHaveLength(0);
  });

  it('still shows the banner when the latest session failed and nothing healthy loaded', async () => {
    const supabaseFetch = fetchMock({
      sessions: () => [{ id: 3, status: 'failed', total_records: 1000, saved_records: 100 }],
    });
    const { api, banners } = load({ supabaseFetch });
    await api.checkForIncompleteSave();
    expect(banners).toHaveLength(1);
  });
});
