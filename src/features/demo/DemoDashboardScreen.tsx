"use client";

import { useEffect } from "react";
import { DashboardScreen } from "@/features/dashboard/DashboardScreen";
import { startDemoBalanceService } from "@/services/demoBalanceService";
import { useAppDispatch } from "@/store/hooks";
import { applyDemoTick, INITIAL_DEMO_BALANCE } from "@/store/demoBalanceSlice";

export function DemoDashboardScreen() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    return startDemoBalanceService(INITIAL_DEMO_BALANCE, (update) => {
      dispatch(applyDemoTick({
        balance: update.balance,
        increment: update.increment,
        updatedAt: update.updatedAt.toISOString(),
      }));
    });
  }, [dispatch]);

  return <DashboardScreen />;
}
