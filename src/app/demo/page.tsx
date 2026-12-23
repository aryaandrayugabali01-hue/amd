import { Providers } from "@/store/Providers";
import { DemoDashboardScreen } from "@/features/demo/DemoDashboardScreen";

export default function DemoPage() {
  return (
    <Providers>
      <DemoDashboardScreen />
    </Providers>
  );
}
