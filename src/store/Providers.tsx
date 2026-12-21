"use client";

import { useEffect, type ReactNode } from "react";
import { Provider } from "react-redux";
import { startDemoBalanceService } from "@/services/demoBalanceService";
import { applyDemoTick, INITIAL_DEMO_BALANCE } from "./demoBalanceSlice";
import { store } from "./index";

function DemoBalanceStream() {
  useEffect(() => {
    return startDemoBalanceService(INITIAL_DEMO_BALANCE, (update) => {
      store.dispatch(
        applyDemoTick({
          balance: update.balance,
          increment: update.increment,
          updatedAt: update.updatedAt.toISOString(),
        }),
      );
    });
  }, []);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <DemoBalanceStream />
      {children}
    </Provider>
  );
}
