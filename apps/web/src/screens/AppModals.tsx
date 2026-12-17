import { DepositAndDateModals } from './modals/DepositAndDateModals';
import { FilterModals } from './modals/FilterModals';
import { LedgerAndReviewModals } from './modals/LedgerAndReviewModals';
import { ProductModals } from './modals/ProductModals';
import type { AppModalsProps, CurrentPeriodData } from './modals/modalTypes';

export type { AppModalsProps, CurrentPeriodData };

export function AppModals(props: AppModalsProps) {
  return (
    <>
      <ProductModals {...props} />
      <DepositAndDateModals {...props} />
      <LedgerAndReviewModals {...props} />
      <FilterModals {...props} />
    </>
  );
}
