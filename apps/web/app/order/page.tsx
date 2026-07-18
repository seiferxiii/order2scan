import { Suspense } from "react";

import { CustomerOrderingPage } from "./customer-ordering-page";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CustomerOrderingPage />
    </Suspense>
  );
}
