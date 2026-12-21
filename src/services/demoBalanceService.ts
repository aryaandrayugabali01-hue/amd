import {
  startDemoBalanceSimulation,
  type DemoBalanceUpdateHandler,
} from "@/features/demo/demo-balance-simulator";

/**
 * Service boundary for the local demo balance stream.
 * This service intentionally has no market-data or production-ledger API.
 */
export function startDemoBalanceService(
  initialBalance: number,
  onUpdate: DemoBalanceUpdateHandler,
): () => void {
  return startDemoBalanceSimulation(initialBalance, onUpdate);
}
