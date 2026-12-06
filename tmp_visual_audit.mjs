import { chromium } from 'playwright';

const EXECUTABLE_PATH = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE_URL = 'http://127.0.0.1:3000/';

const now = Date.now();
const t = (minsAgo) => new Date(now - minsAgo * 60_000).toISOString();

function createInitialEvents() {
  return [
    {
      id: 'product_upsert:p-indomie:0001',
      seq: 1,
      kind: 'product_upsert',
      occurred_at: null,
      occurred_precision: 'NOT_APPLICABLE',
      recorded_at: t(180),
      idempotency_key: 'seed-p1-0001',
      supersedes_event_id: null,
      payload: {
        id: 'p-indomie',
        name: 'Indomie Goreng Original',
        category: 'Makanan',
        unit: 'Dus (40 pcs)',
        packSize: 40,
        costPerPack: 112000,
        sellingPricePerUnit: 3500,
        icon: '🍜',
        active: true,
        discountDay: null,
        discountPerUnit: null,
      },
    },
    {
      id: 'product_upsert:p-teh:0002',
      seq: 2,
      kind: 'product_upsert',
      occurred_at: null,
      occurred_precision: 'NOT_APPLICABLE',
      recorded_at: t(179),
      idempotency_key: 'seed-p2-0002',
      supersedes_event_id: null,
      payload: {
        id: 'p-teh',
        name: 'Teh Pucuk Harum 350ml',
        category: 'Minuman',
        unit: 'Dus (24 pcs)',
        packSize: 24,
        costPerPack: 60000,
        sellingPricePerUnit: 4000,
        icon: '🧃',
        active: true,
        discountDay: null,
        discountPerUnit: null,
      },
    },
    {
      id: 'purchase:pur-1:0003',
      seq: 3,
      kind: 'purchase',
      occurred_at: t(120),
      occurred_precision: 'INSTANT',
      recorded_at: t(120),
      idempotency_key: 'seed-pur1-0003',
      supersedes_event_id: null,
      payload: {
        id: 'pur-1',
        occurredAt: t(120),
        productId: 'p-indomie',
        packs: 1,
        unitsPerPack: 40,
        totalCost: 112000,
        sourceMoney: 'PRIBADI',
      },
    },
    {
      id: 'stock_movement:mov-p1:0004',
      seq: 4,
      kind: 'stock_movement',
      occurred_at: t(120),
      occurred_precision: 'INSTANT',
      recorded_at: t(120),
      idempotency_key: 'seed-mov1-0004',
      supersedes_event_id: null,
      payload: {
        id: 'mov-p1',
        occurredAt: t(120),
        productId: 'p-indomie',
        type: 'IN_PURCHASE',
        quantity: 40,
        unit: 'pcs',
        notes: 'Belanja 1 Dus (@40 pcs)',
      },
    },
    {
      id: 'purchase:pur-2:0005',
      seq: 5,
      kind: 'purchase',
      occurred_at: t(110),
      occurred_precision: 'INSTANT',
      recorded_at: t(110),
      idempotency_key: 'seed-pur2-0005',
      supersedes_event_id: null,
      payload: {
        id: 'pur-2',
        occurredAt: t(110),
        productId: 'p-teh',
        packs: 1,
        unitsPerPack: 24,
        totalCost: 60000,
        sourceMoney: 'PRIBADI',
      },
    },
    {
      id: 'stock_movement:mov-p2:0006',
      seq: 6,
      kind: 'stock_movement',
      occurred_at: t(110),
      occurred_precision: 'INSTANT',
      recorded_at: t(110),
      idempotency_key: 'seed-mov2-0006',
      supersedes_event_id: null,
      payload: {
        id: 'mov-p2',
        occurredAt: t(110),
        productId: 'p-teh',
        type: 'IN_PURCHASE',
        quantity: 24,
        unit: 'pcs',
        notes: 'Belanja 1 Dus (@24 pcs)',
      },
    },
    {
      id: 'stock_movement:chk-1:0007',
      seq: 7,
      kind: 'stock_movement',
      occurred_at: t(40),
      occurred_precision: 'INSTANT',
      recorded_at: t(40),
      idempotency_key: 'seed-chk1-0007',
      supersedes_event_id: null,
      payload: {
        id: 'chk-1',
        occurredAt: t(40),
        productId: 'p-indomie',
        type: 'CHECK_ADJUSTMENT',
        quantity: 30,
        unit: 'pcs',
        notes: 'Cek sisa fisik',
      },
    },
    {
      id: 'sale:sale-1:0008',
      seq: 8,
      kind: 'sale',
      occurred_at: t(40),
      occurred_precision: 'INSTANT',
      recorded_at: t(40),
      idempotency_key: 'seed-sale1-0008',
      supersedes_event_id: null,
      payload: {
        id: 'sale-1',
        occurredAt: t(40),
        productId: 'p-indomie',
        soldUnits: 10,
        sellingPricePerUnit: 3500,
        totalSalesValue: 35000,
        discountTotal: 0,
        cogsTotal: 28000,
      },
    },
    {
      id: 'expense:exp-1:0009',
      seq: 9,
      kind: 'expense',
      occurred_at: t(25),
      occurred_precision: 'INSTANT',
      recorded_at: t(25),
      idempotency_key: 'seed-exp1-0009',
      supersedes_event_id: null,
      payload: {
        id: 'exp-1',
        occurredAt: t(25),
        description: 'Kantong Kresek & Plastik',
        amount: 5000,
        sourceMoney: 'LACI',
      },
    },
  ];
}

async function run() {
  const browser = await chromium.launch({
    executablePath: EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    let serverEvents = createInitialEvents();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('WebSocket') && !text.includes('24678')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === '/api/health' || url.pathname === '/api/ready') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
      }
      if (url.pathname === '/api/auth/session') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, previewMode: false }) });
      }
      if (url.pathname === '/api/v1/events' && req.method() === 'GET') {
        const afterSeq = Number(url.searchParams.get('afterSeq') || '0');
        const slice = serverEvents.filter((e) => e.seq > afterSeq);
        const nextAfterSeq = serverEvents.length ? serverEvents[serverEvents.length - 1].seq : 0;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ events: slice, nextAfterSeq }),
        });
      }
      if (url.pathname === '/api/v1/events/batch' && req.method() === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const currentLast = serverEvents.length ? serverEvents[serverEvents.length - 1].seq : 0;
        if (body.expectedLastSeq !== currentLast) {
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ ok: false, error: 'STALE_SEQUENCE' }),
          });
        }
        const appended = (body.events || []).map((ev, i) => ({
          id: ev.id,
          seq: currentLast + i + 1,
          kind: ev.kind,
          occurred_at: ev.occurredAt ?? null,
          occurred_precision: ev.occurredPrecision ?? 'INSTANT',
          recorded_at: new Date().toISOString(),
          payload: ev.payload,
          supersedes_event_id: ev.supersedesEventId ?? null,
          idempotency_key: ev.idempotencyKey,
        }));
        serverEvents = [...serverEvents, ...appended];
        const lastSeq = serverEvents[serverEvents.length - 1]?.seq ?? currentLast;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ events: appended, duplicate: false, lastSeq }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('.home-priority-panel', { timeout: 15000 });

    // 1. Check Beranda at all responsive widths in light and dark modes
    const widths = [320, 360, 390, 430, 768, 1024, 1440];
    const overflowIssues = [];

    for (const themeMode of ['light', 'dark']) {
      if (themeMode === 'dark') {
        await page.evaluate(() => {
          document.documentElement.setAttribute('data-theme', 'dark');
        });
      } else {
        await page.evaluate(() => {
          document.documentElement.setAttribute('data-theme', 'light');
        });
      }

      for (const w of widths) {
        await page.setViewportSize({ width: w, height: 844 });
        await page.waitForTimeout(80);
        const metrics = await page.evaluate(() => ({
          docScroll: document.documentElement.scrollWidth,
          bodyScroll: document.body.scrollWidth,
          clientW: document.documentElement.clientWidth,
        }));
        if (metrics.docScroll > w || metrics.bodyScroll > w) {
          overflowIssues.push(`Beranda ${themeMode} ${w}px: doc=${metrics.docScroll} body=${metrics.bodyScroll}`);
        }
      }
    }

    // Reset to light mobile 390x844 for deep interactive verification
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);

    // 2. Verify Persistent Dock on mobile & zero (i) in Beranda hero
    const dockVisible = await page.locator('.floating-dock').isVisible();
    const heroInfoButtons = await page.locator('.home-priority-top .info-btn').count();
    console.log('Beranda dockVisible:', dockVisible, 'heroInfoButtons:', heroInfoButtons);

    // 3. Test Beranda Pilih multi-select + Undo
    await page.getByRole('button', { name: 'Pilih' }).first().click();
    await page.locator('.home-activity-card .home-activity-row').first().click();
    const bulkVisible = await page.locator('.bulk-select-bar').isVisible();
    await page.locator('.bulk-select-bar .bulk-delete-btn').click();
    await page.getByRole('button', { name: 'Ya, Hapus Riwayat' }).click();
    await page.waitForSelector('text=dihapus dari riwayat', { timeout: 5000 });
    const undoBtn = page.getByRole('button', { name: 'Undo' });
    const undoVisible = await undoBtn.isVisible();
    if (undoVisible) {
      await undoBtn.click();
      await page.waitForTimeout(300);
    }
    console.log('Beranda multi-select bulkVisible:', bulkVisible, 'undoVisible:', undoVisible);

    // 4. Navigate to Stok -> Cek Sisa Stok & Katalog + Cek Tersimpan Sheet + Tambah Produk 5-step
    await page.locator('.floating-dock').getByRole('button', { name: 'Stok' }).click();
    await page.waitForSelector('.audit-status-strip.is-compact', { timeout: 5000 });
    const cekCardsCount = await page.locator('.stock-check-card').count();
    await page.getByRole('button', { name: /Lihat cek tersimpan/i }).click();
    await page.waitForSelector('text=Cek tersimpan siklus ini', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // Switch to Katalog tab and test Tambah Produk Baru 5-step sheet
    await page.getByRole('button', { name: /Katalog/i }).first().click();
    await page.waitForTimeout(150);
    await page.getByRole('button', { name: '+ Produk' }).first().click();
    await page.waitForSelector('#np-name', { timeout: 5000 });
    await page.fill('#np-name', 'Mie Suksess');
    await page.getByRole('button', { name: 'Renceng', exact: true }).click();
    await page.fill('#np-sell', '2500');
    await page.fill('#np-cost', '20000');
    const previewText = await page.locator('.new-prod-emerald-headline').textContent();
    console.log('Stok 2-row cards:', cekCardsCount, 'Tambah Produk preview:', previewText?.trim());
    // Save product and close
    await page.locator('[role="dialog"]').getByRole('button', { name: /Simpan Produk/i }).click();
    await page.waitForTimeout(400);

    // Check overflow on Stok at 320px & 390px
    for (const w of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.waitForTimeout(80);
      const docScroll = await page.evaluate(() => document.documentElement.scrollWidth);
      if (docScroll > w) overflowIssues.push(`Stok ${w}px: doc=${docScroll}`);
    }
    await page.setViewportSize({ width: 390, height: 844 });

    // 5. Navigate to Setoran -> verify edge-to-edge, no (i) in pocket, Catatan Vaul sheet, sticky CTA
    await page.locator('.floating-dock').getByRole('button', { name: 'Setoran' }).click();
    await page.waitForSelector('.chromatic-pocket-card', { timeout: 5000 });
    const pocketInfoBtns = await page.locator('.chromatic-pocket-card .info-btn').count();
    await page.locator('.slip-utility-deck').getByRole('button', { name: /Catatan/i }).click();
    await page.waitForSelector('text=Catatan Penyerahan Kasir', { timeout: 5000 });
    await page.getByRole('button', { name: '+ Uang Pas' }).click();
    await page.getByRole('button', { name: 'Simpan Catatan' }).click();
    const stickyConfirmBox = await page.locator('.setoran-sticky-confirm .btn-save-deposit').boundingBox();
    console.log('Setoran pocketInfoBtns:', pocketInfoBtns, 'stickyConfirmHeight:', stickyConfirmBox?.height);

    for (const w of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.waitForTimeout(80);
      const docScroll = await page.evaluate(() => document.documentElement.scrollWidth);
      if (docScroll > w) overflowIssues.push(`Setoran ${w}px: doc=${docScroll}`);
    }
    await page.setViewportSize({ width: 390, height: 844 });

    // 6. Navigate to Catat & Lainnya -> Riwayat
    await page.locator('.floating-dock').getByRole('button', { name: 'Catat' }).click();
    await page.waitForTimeout(200);
    const catatScroll = await page.evaluate(() => document.documentElement.scrollWidth);
    if (catatScroll > 390) overflowIssues.push(`Catat 390px: doc=${catatScroll}`);

    await page.locator('.floating-dock').getByRole('button', { name: 'Lainnya' }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /Riwayat/i }).first().click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Kartu', exact: true }).click();
    await page.waitForTimeout(150);
    const riwayatPilihVisible = await page.getByRole('button', { name: 'Pilih' }).first().isVisible();
    const riwayatScroll = await page.evaluate(() => document.documentElement.scrollWidth);
    if (riwayatScroll > 390) overflowIssues.push(`Riwayat 390px: doc=${riwayatScroll}`);

    // 7. Check for any computed orange colors on page
    const orangeCheck = await page.evaluate(() => {
      const hits = [];
      document.querySelectorAll('button, span, div, a, svg').forEach((el) => {
        const cs = getComputedStyle(el);
        for (const prop of ['color', 'backgroundColor', 'borderTopColor']) {
          const val = cs[prop];
          if (val && (val.includes('234, 88, 12') || val.includes('249, 115, 22') || val.includes('194, 65, 12'))) {
            hits.push(`${el.tagName}.${el.className}: ${prop}=${val}`);
          }
        }
      });
      return hits;
    });

    console.log('riwayatPilihVisible:', riwayatPilihVisible);
    console.log('overflowIssues:', overflowIssues);
    console.log('orangeHits:', orangeCheck);
    console.log('consoleErrors:', consoleErrors);
    console.log('pageErrors:', pageErrors);

    if (overflowIssues.length > 0 || orangeCheck.length > 0 || consoleErrors.length > 0 || pageErrors.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
