"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  BanknoteIcon,
  CreditCardIcon,
  DoorClosedIcon,
  SearchIcon,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type Store = Doc<"stores">;
type FloorTable = {
  table: Doc<"tables">;
  session: Doc<"tableSessions"> | null;
  runningBill: { amount: number; currency: "PHP" };
  orderCount: number;
  itemCount: number;
};
type Bill = {
  orders: Array<Doc<"orders"> & { items: Doc<"orderItems">[] }>;
  payments: Doc<"payments">[];
  total: { amount: number; currency: "PHP" };
  paid: { amount: number; currency: "PHP" };
  balance: { amount: number; currency: "PHP" };
};
type CashierMenuItem = {
  _id: Id<"menuItems">;
  name: string;
  sku?: string;
  price: { amount: number; currency: "PHP" };
  categoryName: string;
  preparationTimeMinutes?: number;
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
  const menuItems = useQuery(
    api.scan2order.cashier.menuItems,
    selectedStoreId ? { storeId: selectedStoreId } : "skip",
  ) as CashierMenuItem[] | undefined;

  const selectedTable = useMemo(
    () => floor?.find((entry) => entry.session?._id === selectedSessionId) ?? null,
    [floor, selectedSessionId],
  );
  const selectedStoreName = stores?.find((store) => store._id === selectedStoreId)?.name ?? "Store";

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
                <section className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
                  <div className="rounded-lg border bg-background p-3">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h2 className="text-sm font-semibold">Tables</h2>
                      <Badge variant="secondary">{floor.length}</Badge>
                    </div>
                    <div className="grid gap-2">
                      {floor.map((entry) => (
                        <TableTile
                          key={entry.table._id}
                          entry={entry}
                          isSelected={entry.session?._id === selectedSessionId}
                          onSelect={() => setSelectedSessionId(entry.session?._id ?? null)}
                        />
                      ))}
                    </div>
                  </div>
                  <BillPanel
                    storeName={selectedStoreName}
                    tableName={selectedTable?.table.name}
                    sessionId={selectedSessionId}
                    bill={bill}
                    menuItems={menuItems ?? []}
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
        "rounded-md border bg-background p-3 text-left transition-colors",
        isActive && "hover:border-primary/60",
        isSelected && "border-primary bg-primary/5",
        !isActive && "cursor-default opacity-75",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{entry.table.name}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{formatStatus(entry.table.status)}</p>
        </div>
        <Badge variant={isActive ? "default" : "secondary"}>
          {isActive ? "Open" : "Available"}
        </Badge>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-muted-foreground">Bill</p>
          <p className="font-semibold">{formatCompactMoney(entry.runningBill)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Orders</p>
          <p className="font-semibold">{entry.orderCount}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Items</p>
          <p className="font-semibold">{entry.itemCount}</p>
        </div>
      </div>
    </button>
  );
}

function BillPanel({
  storeName,
  tableName,
  sessionId,
  bill,
  menuItems,
  onClosed,
}: {
  storeName: string;
  tableName?: string;
  sessionId: Id<"tableSessions"> | null;
  bill: Bill | null | undefined;
  menuItems: CashierMenuItem[];
  onClosed: () => void;
}) {
  const addMenuItem = useMutation(api.scan2order.cashier.addMenuItem);
  const addManualItem = useMutation(api.scan2order.cashier.addManualItem);
  const receivePayment = useMutation(api.scan2order.cashier.receivePayment);
  const closeTable = useMutation(api.scan2order.cashier.closeTable);
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [manualQuantity, setManualQuantity] = useState("1");
  const [menuSearch, setMenuSearch] = useState("");
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<Id<"menuItems"> | null>(null);
  const [menuQuantity, setMenuQuantity] = useState("1");
  const [itemNotes, setItemNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (bill?.balance) {
      setPaymentAmount(bill.balance.amount.toFixed(2));
    }
  }, [bill?.balance]);

  const selectedMenuItem = menuItems.find((item) => item._id === selectedMenuItemId) ?? null;
  const filteredMenuItems = menuItems
    .filter((item) => {
      const query = menuSearch.trim().toLowerCase();
      if (!query) return true;
      return [item.name, item.sku, item.categoryName].some((value) =>
        value?.toLowerCase().includes(query),
      );
    })
    .slice(0, 8);

  async function handleMenuItem() {
    if (!sessionId || !selectedMenuItem) return;
    const quantity = Number(menuQuantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      toast.error("Enter a valid quantity.");
      return;
    }

    setIsSubmitting(true);
    try {
      await addMenuItem({
        tableSessionId: sessionId,
        menuItemId: selectedMenuItem._id,
        quantity,
        notes: itemNotes || undefined,
      });
      setSelectedMenuItemId(null);
      setMenuSearch("");
      setMenuQuantity("1");
      setItemNotes("");
      toast.success("Menu item added.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to add menu item.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleManualItem() {
    if (!sessionId) return;
    const price = Math.round(Number(manualPrice) * 100) / 100;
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
    const amount = Math.round(Number(paymentAmount) * 100) / 100;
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

  const itemCount = bill.orders.reduce((count, order) => count + order.items.length, 0);

  return (
    <section className="rounded-lg border bg-background">
      <div className="border-b p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-normal">{tableName ?? "Table bill"}</h2>
              <Badge variant={bill.balance.amount === 0 ? "default" : "secondary"}>
                {bill.balance.amount === 0 ? "Paid" : "Open"}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {bill.orders.length} orders · {itemCount} items · {bill.payments.length} payments
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 lg:min-w-[28rem]">
            <Metric label="Total" value={formatMoney(bill.total)} />
            <Metric label="Paid" value={formatMoney(bill.paid)} />
            <Metric label="Balance" value={formatMoney(bill.balance)} strong />
          </div>
        </div>
      </div>

      <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-3">
          {bill.orders.length === 0 && (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              No billable orders yet.
            </p>
          )}
          {bill.orders.map((order) => (
            <OrderBillCard key={order._id} order={order} />
          ))}
        </div>

        <Tabs defaultValue={bill.balance.amount > 0 ? "payment" : "receipt"} className="min-w-0">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="payment">Payment</TabsTrigger>
            <TabsTrigger value="item">Item</TabsTrigger>
            <TabsTrigger value="receipt">Receipt</TabsTrigger>
          </TabsList>

          <TabsContent value="payment" className="space-y-3 rounded-md border p-3">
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
          </TabsContent>

          <TabsContent value="item" className="space-y-3 rounded-md border p-3">
            <div className="grid gap-2">
              <Label htmlFor="menu-search">Search menu</Label>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  id="menu-search"
                  value={menuSearch}
                  onChange={(event) => setMenuSearch(event.target.value)}
                  placeholder="Search menu item or SKU"
                  className="pl-8"
                />
              </div>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto">
              {filteredMenuItems.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setSelectedMenuItemId(item._id)}
                  className={cn(
                    "grid w-full gap-1 rounded-md border p-2 text-left text-sm transition-colors hover:border-primary/60",
                    selectedMenuItemId === item._id && "border-primary bg-primary/5",
                  )}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.categoryName}
                        {item.sku ? ` · ${item.sku}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold">{formatMoney(item.price)}</span>
                  </span>
                </button>
              ))}
              {filteredMenuItems.length === 0 && (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  No available menu items found.
                </p>
              )}
            </div>

            <div className="grid grid-cols-[7rem_1fr] gap-2">
              <div className="grid gap-2">
                <Label htmlFor="menu-quantity">Qty</Label>
                <Input
                  id="menu-quantity"
                  inputMode="numeric"
                  value={menuQuantity}
                  onChange={(event) => setMenuQuantity(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Selected</Label>
                <div className="flex h-9 items-center rounded-md border px-3 text-sm">
                  {selectedMenuItem ? (
                    <span className="truncate">{selectedMenuItem.name}</span>
                  ) : (
                    <span className="text-muted-foreground">Choose item</span>
                  )}
                </div>
              </div>
            </div>
            <Textarea
              value={itemNotes}
              onChange={(event) => setItemNotes(event.target.value)}
              placeholder="Notes"
              className="min-h-16"
            />
            <Button
              type="button"
              className="w-full gap-1.5"
              disabled={isSubmitting || !selectedMenuItem}
              onClick={handleMenuItem}
            >
              <PlusIcon className="size-4" />
              Add menu item
            </Button>

            <Separator />

            <div className="grid gap-2">
              <Label htmlFor="manual-name">Custom item</Label>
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
              className="min-h-20"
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
          </TabsContent>

          <TabsContent value="receipt" className="rounded-md border p-3">
            <ReceiptPreview
              storeName={storeName}
              tableName={tableName}
              bill={bill}
              onPrint={handlePrintReceipt}
            />
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}

function Metric({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-md bg-muted/45 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-sm font-semibold", strong && "text-base")}>{value}</p>
    </div>
  );
}

function OrderBillCard({ order }: { order: Bill["orders"][number] }) {
  return (
    <article className="rounded-md border">
      <div className="flex items-start justify-between gap-3 border-b px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">#{order.orderNumber}</p>
          <p className="text-xs text-muted-foreground">{formatStatus(order.status)}</p>
        </div>
        <p className="text-sm font-semibold">{formatMoney(order.total)}</p>
      </div>
      <div className="divide-y">
        {order.items.map((item) => (
          <div key={item._id} className="grid gap-1 px-3 py-2 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 font-medium">
                {item.snapshot.quantity}x {item.snapshot.name}
              </span>
              <span className="shrink-0 text-muted-foreground">
                {formatMoney({ amount: item.snapshot.lineTotal, currency: "PHP" })}
              </span>
            </div>
            {item.snapshot.selectedVariant && (
              <p className="text-xs text-muted-foreground">{item.snapshot.selectedVariant.name}</p>
            )}
            {item.snapshot.selectedModifiers.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {item.snapshot.selectedModifiers.map((modifier) => modifier.name).join(", ")}
              </p>
            )}
          </div>
        ))}
      </div>
    </article>
  );
}

function ReceiptPreview({
  storeName,
  tableName,
  bill,
  onPrint,
}: {
  storeName: string;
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

      <div className="thermal-print-root space-y-3 rounded-sm border border-dashed p-3 font-mono text-xs print:border-none print:p-0">
        <div className="text-center">
          <p className="font-semibold uppercase">{storeName}</p>
          <p>Receipt</p>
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
      <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="grid gap-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-[34rem] rounded-lg" />
      </div>
    </div>
  );
}

function formatCompactMoney(money: { amount: number; currency: "PHP" }) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: money.currency,
    maximumFractionDigits: 0,
  }).format(money.amount);
}

function formatMoney(money: { amount: number; currency: "PHP" }) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: money.currency,
    maximumFractionDigits: 2,
  }).format(money.amount);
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
