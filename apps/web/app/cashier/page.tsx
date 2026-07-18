"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  BanknoteIcon,
  CreditCardIcon,
  DoorClosedIcon,
  PlusIcon,
  PrinterIcon,
  ReceiptTextIcon,
  SmartphoneIcon,
  StoreIcon,
  UtensilsIcon,
} from "lucide-react";
import { Link } from "next-view-transitions";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AppSidebar } from "@/features/dashboard/components/app-sidebar";
import { api } from "@repo/backend/convex/_generated/api";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@repo/ui/components/ui/breadcrumb";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type Store = Doc<"stores">;
type FloorTable = {
  table: Doc<"tables">;
  session: Doc<"tableSessions"> | null;
  runningBill: { amount: number; currency: "PHP" };
  orderCount: number;
};
type Bill = {
  orders: Array<Doc<"orders"> & { items: Doc<"orderItems">[] }>;
  payments: Doc<"payments">[];
  total: { amount: number; currency: "PHP" };
  paid: { amount: number; currency: "PHP" };
  balance: { amount: number; currency: "PHP" };
};
type PaymentMethod = "cash" | "gcash" | "maya" | "card";

const paymentMethods: { value: PaymentMethod; label: string; icon: React.ReactNode }[] = [
  { value: "cash", label: "Cash", icon: <BanknoteIcon className="size-4" /> },
  { value: "gcash", label: "GCash", icon: <SmartphoneIcon className="size-4" /> },
  { value: "maya", label: "Maya", icon: <SmartphoneIcon className="size-4" /> },
  { value: "card", label: "Card", icon: <CreditCardIcon className="size-4" /> },
];

export default function CashierPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const access = useQuery(
    api.scan2order.onboarding.getMyMerchantAccess,
    isAuthenticated ? {} : "skip",
  );
  const selectedAccess = access?.[0] ?? null;
  const stores = useQuery(
    api.scan2order.stores.list,
    selectedAccess ? { merchantId: selectedAccess.merchantId } : "skip",
  );
  const [selectedStoreId, setSelectedStoreId] = useState<Id<"stores"> | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<Id<"tableSessions"> | null>(null);

  useEffect(() => {
    if (!selectedStoreId && stores?.[0]) {
      setSelectedStoreId(stores[0]._id);
    }
  }, [selectedStoreId, stores]);

  const floor = useQuery(
    api.scan2order.cashier.floor,
    selectedStoreId ? { storeId: selectedStoreId } : "skip",
  ) as FloorTable[] | undefined;
  const bill = useQuery(
    api.scan2order.cashier.bill,
    selectedSessionId ? { tableSessionId: selectedSessionId } : "skip",
  ) as Bill | null | undefined;

  const selectedTable = useMemo(
    () => floor?.find((entry) => entry.session?._id === selectedSessionId) ?? null,
    [floor, selectedSessionId],
  );

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <CashierSkeleton />}
          {!isLoading && !isAuthenticated && <SignedOutState />}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No cashier access"
              detail="Ask an owner to add your staff account to a merchant."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <CashierHeader
                stores={stores}
                selectedStoreId={selectedStoreId}
                onStoreChange={(storeId) => {
                  setSelectedStoreId(storeId);
                  setSelectedSessionId(null);
                }}
                floor={floor}
              />
              {!stores || !floor ? (
                <CashierSkeleton />
              ) : stores.length === 0 ? (
                <EmptyState
                  title="No active stores"
                  detail="Create a store before opening cashier operations."
                />
              ) : (
                <section className="grid gap-4 xl:grid-cols-[1fr_25rem]">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {floor.map((entry) => (
                      <TableTile
                        key={entry.table._id}
                        entry={entry}
                        isSelected={entry.session?._id === selectedSessionId}
                        onSelect={() => setSelectedSessionId(entry.session?._id ?? null)}
                      />
                    ))}
                  </div>
                  <BillPanel
                    tableName={selectedTable?.table.name}
                    sessionId={selectedSessionId}
                    bill={bill}
                    onClosed={() => setSelectedSessionId(null)}
                  />
                </section>
              )}
            </>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function PageHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center border-b">
      <div className="flex min-w-0 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-2 data-vertical:h-4 data-vertical:self-auto"
        />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage>Cashier dashboard</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function CashierHeader({
  stores,
  selectedStoreId,
  onStoreChange,
  floor,
}: {
  stores: Store[] | undefined;
  selectedStoreId: Id<"stores"> | null;
  onStoreChange: (storeId: Id<"stores">) => void;
  floor: FloorTable[] | undefined;
}) {
  const occupiedCount = floor?.filter((entry) => entry.session).length ?? 0;
  const balance = floor?.reduce((total, entry) => total + entry.runningBill.amount, 0) ?? 0;

  return (
    <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <ReceiptTextIcon className="size-3.5" />
            Floor view
          </Badge>
          <Badge variant="secondary">{occupiedCount} active tables</Badge>
          <Badge variant="secondary">
            {formatMoney({ amount: balance, currency: "PHP" })} open
          </Badge>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
          Cashier settlement
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Review table bills, add counter items, record payments, and close paid sessions.
        </p>
      </div>
      <select
        value={selectedStoreId ?? ""}
        onChange={(event) => onStoreChange(event.target.value as Id<"stores">)}
        className="h-9 rounded-md border bg-background px-3 text-sm"
        aria-label="Select store"
        disabled={!stores?.length}
      >
        {stores?.map((store) => (
          <option key={store._id} value={store._id}>
            {store.name}
          </option>
        ))}
      </select>
    </section>
  );
}

function TableTile({
  entry,
  isSelected,
  onSelect,
}: {
  entry: FloorTable;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const isActive = Boolean(entry.session);
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!isActive}
      className={cn(
        "min-h-36 rounded-lg border bg-background p-4 text-left transition-colors",
        isActive && "hover:border-primary/60",
        isSelected && "border-primary bg-primary/5",
        !isActive && "cursor-default opacity-75",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{entry.table.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{formatStatus(entry.table.status)}</p>
        </div>
        <Badge variant={isActive ? "default" : "secondary"}>
          {isActive ? "Open" : "Available"}
        </Badge>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-2 text-sm">
        <div>
          <p className="text-muted-foreground">Bill</p>
          <p className="font-semibold">{formatMoney(entry.runningBill)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Orders</p>
          <p className="font-semibold">{entry.orderCount}</p>
        </div>
      </div>
    </button>
  );
}

function BillPanel({
  tableName,
  sessionId,
  bill,
  onClosed,
}: {
  tableName?: string;
  sessionId: Id<"tableSessions"> | null;
  bill: Bill | null | undefined;
  onClosed: () => void;
}) {
  const addManualItem = useMutation(api.scan2order.cashier.addManualItem);
  const receivePayment = useMutation(api.scan2order.cashier.receivePayment);
  const closeTable = useMutation(api.scan2order.cashier.closeTable);
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [manualQuantity, setManualQuantity] = useState("1");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (bill?.balance) {
      setPaymentAmount((bill.balance.amount / 100).toFixed(2));
    }
  }, [bill?.balance]);

  async function handleManualItem() {
    if (!sessionId) return;
    const price = Math.round(Number(manualPrice) * 100);
    const quantity = Number(manualQuantity);
    if (!manualName.trim() || !Number.isFinite(price) || price < 0 || !Number.isInteger(quantity)) {
      toast.error("Enter a valid item, price, and quantity.");
      return;
    }

    setIsSubmitting(true);
    try {
      await addManualItem({
        tableSessionId: sessionId,
        name: manualName,
        price: { amount: price, currency: "PHP" },
        quantity,
        notes: notes || undefined,
      });
      setManualName("");
      setManualPrice("");
      setManualQuantity("1");
      setNotes("");
      toast.success("Manual item added.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to add item.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePayment() {
    if (!sessionId) return;
    const amount = Math.round(Number(paymentAmount) * 100);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }

    setIsSubmitting(true);
    try {
      await receivePayment({
        tableSessionId: sessionId,
        method: paymentMethod,
        amount: { amount, currency: "PHP" },
        referenceNumber: referenceNumber || undefined,
      });
      setReferenceNumber("");
      toast.success("Payment recorded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to record payment.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleClose() {
    if (!sessionId) return;
    setIsSubmitting(true);
    try {
      await closeTable({ tableSessionId: sessionId });
      toast.success("Table closed.");
      onClosed();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to close table.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handlePrintReceipt() {
    window.print();
  }

  if (!sessionId) {
    return (
      <aside className="rounded-lg border border-dashed p-6 text-center">
        <UtensilsIcon className="mx-auto size-8 text-muted-foreground" />
        <h2 className="mt-3 text-lg font-semibold">Select an active table</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Open table bills appear here for settlement.
        </p>
      </aside>
    );
  }

  if (bill === undefined) {
    return <Skeleton className="h-[40rem] rounded-lg" />;
  }

  if (bill === null) {
    return (
      <EmptyState title="Bill unavailable" detail="This table session may have been closed." />
    );
  }

  return (
    <aside className="rounded-lg border bg-background">
      <div className="border-b p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{tableName ?? "Table bill"}</h2>
            <p className="text-sm text-muted-foreground">
              {bill.orders.length} orders · {bill.payments.length} payments
            </p>
          </div>
          <Badge variant={bill.balance.amount === 0 ? "default" : "secondary"}>
            {bill.balance.amount === 0 ? "Paid" : "Open"}
          </Badge>
        </div>
      </div>

      <div className="space-y-5 p-4">
        <div className="space-y-2">
          {bill.orders.length === 0 && (
            <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              No billable orders yet.
            </p>
          )}
          {bill.orders.map((order) => (
            <div
              key={order._id}
              className="flex items-center justify-between gap-3 rounded-md border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">#{order.orderNumber}</p>
                <p className="text-xs text-muted-foreground">{formatStatus(order.status)}</p>
              </div>
              <p className="text-sm font-semibold">{formatMoney(order.total)}</p>
            </div>
          ))}
        </div>

        <div className="rounded-md bg-muted/45 p-3 text-sm">
          <div className="flex justify-between">
            <span>Total</span>
            <strong>{formatMoney(bill.total)}</strong>
          </div>
          <div className="mt-1 flex justify-between text-muted-foreground">
            <span>Paid</span>
            <span>{formatMoney(bill.paid)}</span>
          </div>
          <Separator className="my-2" />
          <div className="flex justify-between text-base">
            <span>Balance</span>
            <strong>{formatMoney(bill.balance)}</strong>
          </div>
        </div>

        <ReceiptPreview tableName={tableName} bill={bill} onPrint={handlePrintReceipt} />

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Manual item</h3>
          <div className="grid gap-2">
            <Label htmlFor="manual-name">Item</Label>
            <Input
              id="manual-name"
              value={manualName}
              onChange={(event) => setManualName(event.target.value)}
              placeholder="Counter item"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-2">
              <Label htmlFor="manual-price">Price</Label>
              <Input
                id="manual-price"
                inputMode="decimal"
                value={manualPrice}
                onChange={(event) => setManualPrice(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="manual-quantity">Qty</Label>
              <Input
                id="manual-quantity"
                inputMode="numeric"
                value={manualQuantity}
                onChange={(event) => setManualQuantity(event.target.value)}
              />
            </div>
          </div>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notes"
          />
          <Button
            type="button"
            variant="outline"
            className="w-full gap-1.5"
            disabled={isSubmitting}
            onClick={handleManualItem}
          >
            <PlusIcon className="size-4" />
            Add item
          </Button>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Payment</h3>
          <div className="grid grid-cols-2 gap-2">
            {paymentMethods.map((method) => (
              <Button
                key={method.value}
                type="button"
                variant={paymentMethod === method.value ? "default" : "outline"}
                className="justify-start gap-1.5"
                onClick={() => setPaymentMethod(method.value)}
              >
                {method.icon}
                {method.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="payment-amount">Amount</Label>
            <Input
              id="payment-amount"
              inputMode="decimal"
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="reference-number">Reference</Label>
            <Input
              id="reference-number"
              value={referenceNumber}
              onChange={(event) => setReferenceNumber(event.target.value)}
              placeholder="Optional"
            />
          </div>
          <Button
            type="button"
            className="w-full gap-1.5"
            disabled={isSubmitting}
            onClick={handlePayment}
          >
            <ReceiptTextIcon className="size-4" />
            Record payment
          </Button>
        </div>

        <Button
          type="button"
          variant="secondary"
          className="w-full gap-1.5"
          disabled={isSubmitting || bill.balance.amount > 0}
          onClick={handleClose}
        >
          <DoorClosedIcon className="size-4" />
          Close table
        </Button>
      </div>
    </aside>
  );
}

function ReceiptPreview({
  tableName,
  bill,
  onPrint,
}: {
  tableName?: string;
  bill: Bill;
  onPrint: () => void;
}) {
  return (
    <div className="rounded-md border bg-background p-3">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Receipt</h3>
          <p className="text-xs text-muted-foreground">Printable table bill</p>
        </div>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={onPrint}>
          <PrinterIcon className="size-4" />
          Print
        </Button>
      </div>

      <div className="space-y-3 rounded-sm border border-dashed p-3 font-mono text-xs print:border-none print:p-0">
        <div className="text-center">
          <p className="font-semibold">Scan2Order Receipt</p>
          <p>{tableName ?? "Table bill"}</p>
          <p>{formatDateTime(Date.now())}</p>
        </div>

        <Separator />

        <div className="space-y-2">
          {bill.orders
            .filter((order) => order.status !== "cancelled")
            .map((order) => (
              <div key={order._id} className="space-y-1">
                <div className="flex justify-between gap-3 font-semibold">
                  <span>#{order.orderNumber}</span>
                  <span>{formatMoney(order.total)}</span>
                </div>
                {order.items.map((item) => (
                  <div key={item._id} className="pl-2 text-muted-foreground">
                    <div className="flex justify-between gap-3">
                      <span>
                        {item.snapshot.quantity}x {item.snapshot.name}
                      </span>
                      <span>
                        {formatMoney({ amount: item.snapshot.lineTotal, currency: "PHP" })}
                      </span>
                    </div>
                    {item.snapshot.selectedVariant && <p>{item.snapshot.selectedVariant.name}</p>}
                    {item.snapshot.selectedModifiers.length > 0 && (
                      <p>
                        {item.snapshot.selectedModifiers
                          .map((modifier) => modifier.name)
                          .join(", ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ))}
        </div>

        <Separator />

        <div className="space-y-1">
          <ReceiptLine label="Total" value={formatMoney(bill.total)} strong />
          <ReceiptLine label="Paid" value={formatMoney(bill.paid)} />
          <ReceiptLine label="Balance" value={formatMoney(bill.balance)} strong />
        </div>

        {bill.payments.length > 0 && (
          <>
            <Separator />
            <div className="space-y-1">
              {bill.payments
                .filter((payment) => payment.status === "paid")
                .map((payment) => (
                  <ReceiptLine
                    key={payment._id}
                    label={formatStatus(payment.method)}
                    value={formatMoney(payment.amount)}
                  />
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ReceiptLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "font-semibold")}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function SignedOutState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold">Staff sign-in required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Cashier access is limited to active merchant staff.
        </p>
        <Button asChild className="mt-5">
          <Link href="/sign-in">Go to sign in</Link>
        </Button>
      </div>
    </div>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex min-h-[45vh] items-center justify-center rounded-lg border border-dashed p-6 text-center">
      <div className="max-w-sm">
        <StoreIcon className="mx-auto size-8 text-muted-foreground" />
        <h2 className="mt-3 text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

function CashierSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-24 rounded-lg" />
      <div className="grid gap-4 xl:grid-cols-[1fr_25rem]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-36 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-[40rem] rounded-lg" />
      </div>
    </div>
  );
}

function formatMoney(money: { amount: number; currency: "PHP" }) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: money.currency,
    maximumFractionDigits: 0,
  }).format(money.amount / 100);
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " ");
}

function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(timestamp));
}
