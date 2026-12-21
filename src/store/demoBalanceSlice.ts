import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export const INITIAL_DEMO_BALANCE = 12_450_000;

export interface DemoTransaction {
  id: string;
  increment: number;
  createdAt: string;
}

interface DemoBalanceState {
  balance: number;
  latestIncrement: number;
  transactions: DemoTransaction[];
}

const initialState: DemoBalanceState = {
  balance: INITIAL_DEMO_BALANCE,
  latestIncrement: 0,
  transactions: [],
};

const demoBalanceSlice = createSlice({
  name: "demoBalance",
  initialState,
  reducers: {
    applyDemoTick(
      state,
      action: PayloadAction<{ balance: number; increment: number; updatedAt: string }>,
    ) {
      state.balance = action.payload.balance;
      state.latestIncrement = action.payload.increment;
      state.transactions.unshift({
        id: action.payload.updatedAt + "-" + action.payload.increment,
        increment: action.payload.increment,
        createdAt: action.payload.updatedAt,
      });
      state.transactions = state.transactions.slice(0, 20);
    },
  },
});

export const { applyDemoTick } = demoBalanceSlice.actions;
export default demoBalanceSlice.reducer;
