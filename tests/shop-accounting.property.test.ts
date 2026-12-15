import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { calculate } from '@/engine/v1/calculate';
import { calculatePurchasePreview } from '@/engine/v1/purchase-preview';
import { runStoreFinancialEngine, type CatalogProduct } from '@/engine/v1/engineBridge';
import { createDefaultPayload } from '@/storage/storageAdapter';
import type { TokoSakalaPayload } from '@/storage/types';

function makeCatalogProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: 'prop-item',
    name: 'Produk Uji',
    category: 'Makanan',
    unit: 'Dus (24 pcs)',
    packSize: 24,
    costPerPack: 72000,
    sellingPricePerUnit: 4000,
    icon: '📦',
    active: true,
    discountDay: null,
    discountPerUnit: null,
    ...overrides,
  };
}

describe('TOKO-SAKALA Accounting Property-Based Invariants', () => {
  it('property 1: pack-to-pcs conversion and roundHalfUp unit modal hold for all valid safe integers', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500 }),
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 100, max: 5_000_000 }),
        fc.integer({ min: 100, max: 500_000 }),
        (packs, unitsPerPack, costPerPack, sellingPricePerUnit) => {
          const preview = calculatePurchasePreview({
            packs,
            unitsPerPack,
            costPerPack,
            sellingPricePerUnit,
          });
          expect(preview).not.toBeNull();
          if (!preview) return;

          const expectedTotalUnits = packs * unitsPerPack;
          const expectedTotalCost = packs * costPerPack;
          const expectedUnitCost = Math.floor(expectedTotalCost / expectedTotalUnits + 0.5);

          expect(preview.totalUnits).toBe(expectedTotalUnits);
          expect(preview.totalCost).toBe(expectedTotalCost);
          expect(preview.unitCostRounded).toBe(expectedUnitCost);
          expect(preview.unitPriceDifference).toBe(sellingPricePerUnit - expectedUnitCost);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('property 2: unknown modal stock stays unknown (never fake 0) and is consumed before known-cost stock', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 100 }),
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 500, max: 50000 }),
        (openUnits, packs, unitsPerPack, costPerPack) => {
          const soldFromUnknown = Math.min(openUnits, Math.max(1, Math.floor(openUnits / 2)));
          const totalIn = openUnits + packs * unitsPerPack;
          const observedUnits = totalIn - soldFromUnknown;
          const totalCost = packs * costPerPack;

          const out = calculate({
            asOf: '2026-10-10T18:00:00.000Z',
            products: [{ id: 'p1', name: 'Barang Uji', sellingPrice: 5000, active: true }],
            events: [
              { id: 'e1', seq: 1, occurredAt: '2026-10-08T08:00:00.000Z', type: 'opening_stock', productId: 'p1', units: openUnits },
              { id: 'e2', seq: 2, occurredAt: '2026-10-09T08:00:00.000Z', type: 'purchase', productId: 'p1', packs, unitsPerPack, totalCost, sourceMoney: 'SETORAN' },
              { id: 'e3', seq: 3, occurredAt: '2026-10-10T17:00:00.000Z', type: 'stock_check', productId: 'p1', observedUnits },
            ],
          });

          const prod = out.products[0];
          expect(prod.unitsSold).toBe(soldFromUnknown);
          expect(prod.unknownCostUnits).toBe(openUnits - soldFromUnknown);
          expect(prod.knownCostUnits).toBe(packs * unitsPerPack);
          expect(out.totals.certainty).toBe('BELUM_DIKETAHUI');
          expect(out.totals.profit).toBeNull();
        }
      ),
      { numRuns: 75 }
    );
  });

  it('property 3: consolidated DISKON expenses stay exact, merge into expensesTotal without double subtraction, and avoid false review flags', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 5, max: 40 }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 100, max: 10000 }),
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 2500, max: 15000 }),
        (unitsPerPack, rawSold, discountAmount, opsExpense, sellingPricePerUnit) => {
          const sold = Math.min(unitsPerPack, rawSold);
          const remaining = unitsPerPack - sold;

          const product = makeCatalogProduct({
            packSize: unitsPerPack,
            costPerPack: unitsPerPack * 1500,
            sellingPricePerUnit,
            discountDay: 'Jumat',
            discountPerUnit: 500,
          });

          const basePayload: TokoSakalaPayload = {
            ...createDefaultPayload(),
            products: [{ ...product, active: true }],
            purchaseRecords: [
              {
                id: 'pur-1',
                occurredAt: '2026-10-08T08:00:00.000Z', // Thursday
                productId: product.id,
                packs: 1,
                unitsPerPack,
                totalCost: unitsPerPack * 1500,
                sourceMoney: 'PRIBADI',
              },
            ],
            stockMovements: [
              {
                id: 'chk-open',
                occurredAt: '2026-10-08T10:00:00.000Z', // Thursday
                productId: product.id,
                type: 'CHECK_ADJUSTMENT',
                quantity: unitsPerPack,
                unit: product.unit,
              },
              {
                id: 'chk-next',
                occurredAt: '2026-10-09T10:00:00.000Z', // Friday
                productId: product.id,
                type: 'CHECK_ADJUSTMENT',
                quantity: remaining,
                unit: product.unit,
              },
            ],
            expenses: [
              ...(opsExpense > 0
                ? [
                    {
                      id: 'exp-ops',
                      occurredAt: '2026-10-09T09:00:00.000Z',
                      description: 'Plastik',
                      amount: opsExpense,
                      sourceMoney: 'LACI' as const,
                    },
                  ]
                : []),
              {
                id: 'exp-disc',
                occurredAt: '2026-10-09T10:05:00.000Z',
                description: 'Diskon Harian',
                amount: discountAmount,
                sourceMoney: 'LACI' as const,
                expenseCategory: 'DISKON' as const,
                discountDay: 'Jumat' as const,
              },
            ],
          };

          const summary = runStoreFinancialEngine(
            basePayload,
            [product],
            '2026-10-09T23:59:59.999Z'
          );

          expect(summary.grossSales).toEqual({
            min: sold * sellingPricePerUnit,
            max: sold * sellingPricePerUnit,
          });
          expect(summary.discountTotal).toEqual({
            min: discountAmount,
            max: discountAmount,
          });
          expect(summary.manualDiscountTotal).toBe(discountAmount);
          expect(summary.expensesOperational).toBe(opsExpense);
          expect(summary.expensesTotal).toBe(opsExpense + discountAmount);
          expect(summary.untungKotor.min).toBe(
            Math.max(0, summary.grossSales.min - discountAmount)
          );
          expect(summary.totalStockRetailPotential).toBe(unitsPerPack * sellingPricePerUnit);
          expect(summary.omzetBersih.min).toBe(
            summary.totalStockRetailPotential - opsExpense - discountAmount - remaining * sellingPricePerUnit
          );
          expect(summary.saldoAkhirToko).toBe(summary.omzetBersih.min - summary.totalDeposits);
          expect(summary.hasDiscountReview).toBe(false);
          expect(summary.certainty).toBe('PASTI');
        }
      ),
      { numRuns: 75 }
    );
  });

  it('property 4: Prive (owner_withdrawal) never reduces untungBersih, labaSetelahModal, or expectedDeposit', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1000, max: 200_000 }),
        (soldUnits, priveAmount) => {
          const product = makeCatalogProduct({
            packSize: 24,
            costPerPack: 48000, // Rp 2.000/pcs
            sellingPricePerUnit: 3500,
          });

          const basePayload: TokoSakalaPayload = {
            ...createDefaultPayload(),
            products: [{ ...product, active: true }],
            purchaseRecords: [
              {
                id: 'pur-1',
                occurredAt: '2026-10-08T08:00:00.000Z',
                productId: product.id,
                packs: 1,
                unitsPerPack: 24,
                totalCost: 48000,
                sourceMoney: 'PRIBADI',
              },
            ],
            stockMovements: [
              {
                id: 'chk-1',
                occurredAt: '2026-10-09T18:00:00.000Z',
                productId: product.id,
                type: 'CHECK_ADJUSTMENT',
                quantity: 24 - soldUnits,
                unit: product.unit,
              },
            ],
            deposits: [
              {
                id: 'dep-1',
                occurredAt: '2026-10-09T19:00:00.000Z',
                expectedAmount: soldUnits * 3500,
                receivedAmount: soldUnits * 3500,
                discrepancy: 0,
              },
            ],
          };

          const beforePrive = runStoreFinancialEngine(basePayload, [product], '2026-10-09T23:59:59.999Z');
          const afterPrive = runStoreFinancialEngine(
            {
              ...basePayload,
              ownerWithdrawals: [
                {
                  id: 'w-1',
                  occurredAt: '2026-10-09T20:00:00.000Z',
                  amount: priveAmount,
                  notes: 'Ambil pribadi uji',
                },
              ],
            },
            [product],
            '2026-10-09T23:59:59.999Z'
          );

          expect(afterPrive.untungBersih).toEqual(beforePrive.untungBersih);
          expect(afterPrive.labaSetelahModal).toEqual(beforePrive.labaSetelahModal);
          expect(afterPrive.expectedDeposit).toBe(beforePrive.expectedDeposit);
          expect(afterPrive.ownerWithdrawalsTotal).toBe(priveAmount);
          expect(afterPrive.uangDiTangan).toBe(beforePrive.uangDiTangan - priveAmount);
        }
      ),
      { numRuns: 75 }
    );
  });

  it('property 5: LOSS_DAMAGE reduces physical stock & post-damage profit without reducing expectedDeposit, and deposit deficits do not carry forward', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 500, max: 5000 }),
        (soldUnits, damagedUnits, unitCost) => {
          const packSize = 24;
          const product = makeCatalogProduct({
            packSize,
            costPerPack: packSize * unitCost,
            sellingPricePerUnit: unitCost + 1500,
          });

          const totalRevenue = soldUnits * product.sellingPricePerUnit;
          const partialReceived = Math.max(0, totalRevenue - 2000);

          const basePayload: TokoSakalaPayload = {
            ...createDefaultPayload(),
            products: [{ ...product, active: true }],
            purchaseRecords: [
              {
                id: 'pur-1',
                occurredAt: '2026-10-08T08:00:00.000Z',
                productId: product.id,
                packs: 1,
                unitsPerPack: packSize,
                totalCost: packSize * unitCost,
                sourceMoney: 'PRIBADI',
              },
            ],
            stockMovements: [
              {
                id: 'chk-1',
                occurredAt: '2026-10-09T17:00:00.000Z',
                productId: product.id,
                type: 'CHECK_ADJUSTMENT',
                quantity: packSize - soldUnits,
                unit: product.unit,
              },
            ],
            deposits: [
              {
                id: 'dep-1',
                occurredAt: '2026-10-09T18:00:00.000Z',
                expectedAmount: totalRevenue,
                receivedAmount: partialReceived,
                discrepancy: partialReceived - totalRevenue,
              },
            ],
          };

          const beforeDamage = runStoreFinancialEngine(basePayload, [product], '2026-10-09T23:59:59.999Z');
          const afterDamage = runStoreFinancialEngine(
            {
              ...basePayload,
              stockMovements: [
                ...basePayload.stockMovements,
                {
                  id: 'dmg-1',
                  occurredAt: '2026-10-09T19:00:00.000Z',
                  productId: product.id,
                  type: 'LOSS_DAMAGE',
                  quantity: damagedUnits,
                  unit: product.unit,
                },
              ],
            },
            [product],
            '2026-10-09T23:59:59.999Z'
          );

          expect(afterDamage.stockByProduct.get(product.id)?.availableUnits).toBe(
            packSize - soldUnits - damagedUnits
          );
          expect(afterDamage.grossSales).toEqual(beforeDamage.grossSales);
          expect(afterDamage.cumulativeExpectedDeposit).toBe(beforeDamage.cumulativeExpectedDeposit);
          expect(afterDamage.runningExpectedDeposit).toBe(0);
          expect(afterDamage.damageLossTotal).toBe(damagedUnits * unitCost);
          expect(afterDamage.labaSetelahModalDanRusak?.min).toBe(
            (beforeDamage.labaSetelahModal?.min ?? 0) - damagedUnits * unitCost
          );
        }
      ),
      { numRuns: 75 }
    );
  });
});
