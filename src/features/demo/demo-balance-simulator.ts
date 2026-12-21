/**
 * AMD Quantum demo-only balance simulator.
 *
 * This module produces fictional increments for a clearly labelled demo view.
 * It does not call a market-price API, persist balances, or update a real
 * account/ledger. Do not connect its output to deposits, withdrawals,
 * settlement, investment statements, or production account balances.
 */

export const DEMO_BALANCE_MODE = "SIMULATED_DEMO" as const;
export const DEMO_BALANCE_LABEL = "SIMULASI DEMO" as const;

export const DEMO_PROFIT_MIN = 10;
export const DEMO_PROFIT_MAX = 100;
export const DEMO_PROFIT_INTERVAL_MS = 5_000;

export interface DemoBalanceUpdate {
  mode: typeof DEMO_BALANCE_MODE;
  label: typeof DEMO_BALANCE_LABEL;
  balance: number;
  increment: number;
  updatedAt: Date;
}

export type DemoBalanceUpdateHandler = (update: DemoBalanceUpdate) => void;

/**
 * Returns an inclusive random integer between 10 and 100.
 * The amount uses the same unit as the supplied demo balance.
 */
export function randomDemoProfit(random: () => number = Math.random): number {
  const sample = random();

  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new RangeError("Random source must return a number in the range [0, 1).");
  }

  return Math.floor(sample * (DEMO_PROFIT_MAX - DEMO_PROFIT_MIN + 1))
    + DEMO_PROFIT_MIN;
}

/**
 * Starts a local-only demo balance simulation.
 *
 * Every 5 seconds the demo balance increases by a random integer from 10 to
 * 100. The returned function stops the timer. Initial balance is not changed
 * until the first interval tick.
 */
export function startDemoBalanceSimulation(
  initialBalance: number,
  onUpdate: DemoBalanceUpdateHandler,
  random: () => number = Math.random,
): () => void {
  if (!Number.isFinite(initialBalance) || initialBalance < 0) {
    throw new RangeError("Initial demo balance must be a finite non-negative number.");
  }

  if (typeof onUpdate !== "function") {
    throw new TypeError("onUpdate must be a function.");
  }

  let balance = initialBalance;

  const timer = setInterval(() => {
    const increment = randomDemoProfit(random);
    balance += increment;

    onUpdate({
      mode: DEMO_BALANCE_MODE,
      label: DEMO_BALANCE_LABEL,
      balance,
      increment,
      updatedAt: new Date(),
    });
  }, DEMO_PROFIT_INTERVAL_MS);

  return () => clearInterval(timer);
}
