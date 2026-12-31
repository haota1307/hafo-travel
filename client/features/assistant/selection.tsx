"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import type { GuestCounts } from "@/features/departures/departure-selection";

export type TourSelection = {
  slug: string;
  departureId?: string;
} & Partial<GuestCounts>;

const SelectionContext = createContext<RefObject<
  TourSelection | undefined
> | null>(null);

export function SelectionProvider({ children }: { children: ReactNode }) {
  const selectionRef = useRef<TourSelection | undefined>(undefined);

  return <SelectionContext value={selectionRef}>{children}</SelectionContext>;
}

export function useSelection() {
  return useContext(SelectionContext);
}

export function useTourSelection(
  slug: string | undefined,
  departureId: string | undefined,
  { adultCount, childCount, infantCount }: Partial<GuestCounts>,
) {
  const selectionRef = useSelection();

  useEffect(() => {
    if (!selectionRef || !slug) {
      return;
    }

    selectionRef.current = {
      slug,
      departureId,
      adultCount,
      childCount,
      infantCount,
    };

    return () => {
      selectionRef.current = undefined;
    };
  }, [selectionRef, slug, departureId, adultCount, childCount, infantCount]);
}
