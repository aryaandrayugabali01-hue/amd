import { configureStore } from "@reduxjs/toolkit";
import demoBalanceReducer from "./demoBalanceSlice";

export const store = configureStore({
  reducer: {
    demoBalance: demoBalanceReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
