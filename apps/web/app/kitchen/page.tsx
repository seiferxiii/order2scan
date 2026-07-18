"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  BellRingIcon,
  CheckCircle2Icon,
  ChefHatIcon,
  FlameKindlingIcon,
  PackageCheckIcon,
  PlayIcon,
  ShieldCheckIcon,
  StoreIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { Link } from "next-view-transitions";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type Store = Doc<"stores">;
type KitchenOrder = Doc<"orders"> & {
  table: Doc<"tables"> | null;
  items: Doc<"orderItems">[];
};
type KitchenStatus = "submitted" | "accepted" | "preparing" | "ready" | "served";

const columns: {
  status: KitchenStatus;
  title: string;
  icon: React.ReactNode;
  next?: { status: "accepted" | "preparing" | "ready" | "served"; label: string };
}[] = [
  {
    status: "submitted",
    title: "Pending",
    icon: <BellRingIcon className="size-4" />,
    next: { status: "accepted", label: "Accept" },
  },
  {
    status: "accepted",
    title: "Accepted",
    icon: <PlayIcon className="size-4" />,
    next: { status: "preparing", label: "Start" },
  },
  {
    status: "preparing",
    title: "Preparing",
    icon: <FlameKindlingIcon className="size-4" />,
    next: { status: "ready", label: "Ready" },
  },
  {
    status: "ready",
    title: "Ready",
    icon: <PackageCheckIcon className="size-4" />,
    next: { status: "served", label: "Complete" },
  },
  {
    status: "served",
    title: "Completed",
    icon: <ShieldCheckIcon className="size-4" />,
  },
];

export default function KitchenPage() {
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

  useEffect(() => {
    if (!selectedStoreId && stores?.[0]) {
      setSelectedStoreId(stores[0]._id);
    }
  }, [selectedStoreId, stores]);

  const orders = useQuery(
    api.scan2order.orders.listActiveForStore,
    selectedStoreId ? { storeId: selectedStoreId } : "skip",
  ) as KitchenOrder[] | undefined;
  const transition = useMutation(api.scan2order.orders.transition);
  const [busyOrderId, setBusyOrderId] = useState<Id<"orders"> | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [seenOrderIds, setSeenOrderIds] = useState<Set<string>>(new Set());
  const [seenStoreId, setSeenStoreId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const previousNewOrderIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeOrders = orders ?? [];
  const newOrderIds = useMemo(() => {
    if (!orders || seenStoreId !== selectedStoreId) return new Set<string>();
    return new Set(
      orders.filter((order) => !seenOrderIds.has(order._id)).map((order) => order._id),
    );
  }, [orders, seenOrderIds, seenStoreId, selectedStoreId]);

  useEffect(() => {
    if (!selectedStoreId) return;
    const stored = window.localStorage.getItem(seenOrdersStorageKey(selectedStoreId));
    setSeenOrderIds(new Set(stored ? JSON.parse(stored) : []));
    setSeenStoreId(selectedStoreId);
    previousNewOrderIdsRef.current = new Set();
  }, [selectedStoreId]);

  useEffect(() => {
    if (!orders || !selectedStoreId || seenStoreId !== selectedStoreId) return;

    const currentNewOrderIds = new Set(newOrderIds);
    const incomingOrderIds = [...currentNewOrderIds].filter(
      (orderId) => !previousNewOrderIdsRef.current.has(orderId),
    );
    previousNewOrderIdsRef.current = currentNewOrderIds;

    if (incomingOrderIds.length > 0 && soundEnabled) {
      playNewOrderTone();
    }
  }, [orders, selectedStoreId, seenStoreId, newOrderIds, soundEnabled]);

  function markOrdersSeen(orderIds: Id<"orders">[]) {
    if (!selectedStoreId) return;

    setSeenOrderIds((current) => {
      const next = new Set(current);
      for (const orderId of orderIds) next.add(orderId);
      window.localStorage.setItem(seenOrdersStorageKey(selectedStoreId), JSON.stringify([...next]));
      return next;
    });
  }

  function handleSoundToggle() {
    setSoundEnabled((enabled) => {
      const next = !enabled;
      if (next) {
        playNewOrderTone();
      }
      return next;
    });
  }

  async function handleTransition(
    orderId: Id<"orders">,
    status: "accepted" | "preparing" | "ready" | "served",
  ) {
    markOrdersSeen([orderId]);
    setBusyOrderId(orderId);
    try {
      await transition({ orderId, status });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update order.");
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader title="Kitchen display" />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <KitchenSkeleton />}
          {!isLoading && !isAuthenticated && <SignedOutState />}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No kitchen access"
              detail="Ask an owner to add your staff account to a merchant."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <KitchenHeader
                stores={stores}
                selectedStoreId={selectedStoreId}
                onStoreChange={setSelectedStoreId}
                orderCount={activeOrders.length}
                soundEnabled={soundEnabled}
                onSoundToggle={handleSoundToggle}
              />
              {!stores || !orders ? (
                <KitchenSkeleton />
              ) : stores.length === 0 ? (
                <EmptyState
                  title="No active stores"
                  detail="Create a store before opening the kitchen board."
                />
              ) : (
                <section className="flex gap-3 overflow-x-auto pb-3">
                  {columns.map((column) => {
                    const columnOrders = activeOrders.filter(
                      (order) => order.status === column.status,
                    );
                    return (
                      <div
                        key={column.status}
                        className="min-w-[18rem] flex-1 rounded-lg border bg-muted/20 xl:min-w-[16rem]"
                      >
                        <div className="flex items-center justify-between gap-2 border-b p-3">
                          <div className="flex items-center gap-2">
                            <span className="flex size-7 items-center justify-center rounded-md bg-background text-muted-foreground">
                              {column.icon}
                            </span>
                            <h2 className="text-sm font-semibold">{column.title}</h2>
                          </div>
                          <Badge variant="secondary">{columnOrders.length}</Badge>
                        </div>
                        <div className="space-y-3 p-3">
                          {columnOrders.length === 0 && (
                            <div className="flex min-h-28 items-center justify-center rounded-md border border-dashed bg-background/60 p-4 text-center text-sm text-muted-foreground">
                              No tickets
                            </div>
                          )}
                          {columnOrders.map((order) => (
                            <KitchenTicket
                              key={order._id}
                              order={order}
                              now={now}
                              isNew={newOrderIds.has(order._id)}
                              next={column.next}
                              isBusy={busyOrderId === order._id}
                              onMarkSeen={markOrdersSeen}
                              onTransition={handleTransition}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
            </>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function PageHeader({ title }: { title: string }) {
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
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function KitchenHeader({
  stores,
  selectedStoreId,
  onStoreChange,
  orderCount,
  soundEnabled,
  onSoundToggle,
}: {
  stores: Store[] | undefined;
  selectedStoreId: Id<"stores"> | null;
  onStoreChange: (storeId: Id<"stores">) => void;
  orderCount: number;
  soundEnabled: boolean;
  onSoundToggle: () => void;
}) {
  return (
    <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <ChefHatIcon className="size-3.5" />
            Live board
          </Badge>
          <Badge variant="secondary">{orderCount} active tickets</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">Kitchen queue</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Accept, prepare, and complete QR orders as they arrive from tables.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={soundEnabled ? "default" : "outline"}
          size="sm"
          className="gap-1.5"
          onClick={onSoundToggle}
        >
          {soundEnabled ? <Volume2Icon className="size-4" /> : <VolumeXIcon className="size-4" />}
          {soundEnabled ? "Sound on" : "Sound off"}
        </Button>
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
      </div>
    </section>
  );
}

function KitchenTicket({
  order,
  now,
  isNew,
  next,
  isBusy,
  onMarkSeen,
  onTransition,
}: {
  order: KitchenOrder;
  now: number;
  isNew: boolean;
  next?: { status: "accepted" | "preparing" | "ready" | "served"; label: string };
  isBusy: boolean;
  onMarkSeen: (orderIds: Id<"orders">[]) => void;
  onTransition: (
    orderId: Id<"orders">,
    status: "accepted" | "preparing" | "ready" | "served",
  ) => void;
}) {
  return (
    <article
      className={cn(
        "rounded-lg border bg-background p-3 shadow-sm transition-colors",
        isNew && "border-primary bg-primary/5",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold">#{order.orderNumber}</h3>
            {isNew && <Badge>New</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {order.table?.name ?? "Table"} ·{" "}
            {formatElapsed(now - (order.submittedAt ?? order.createdAt))}
          </p>
        </div>
        <Badge
          variant={order.status === "ready" ? "default" : "outline"}
          className="shrink-0 whitespace-nowrap"
        >
          {formatStatus(order.status)}
        </Badge>
      </div>

      <div className="mt-3 space-y-2">
        {order.items.map((item) => (
          <div key={item._id} className="rounded-md bg-muted/45 p-2">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-sm font-medium">
                {item.snapshot.quantity}x {item.snapshot.name}
              </p>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatMoney({ amount: item.snapshot.lineTotal, currency: "PHP" })}
              </span>
            </div>
            {item.snapshot.selectedVariant && (
              <p className="mt-1 text-xs text-muted-foreground">
                {item.snapshot.selectedVariant.name}
              </p>
            )}
            {item.snapshot.selectedModifiers.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {item.snapshot.selectedModifiers.map((modifier) => modifier.name).join(", ")}
              </p>
            )}
            {item.snapshot.specialInstructions && (
              <p className="mt-2 rounded border bg-background px-2 py-1 text-xs">
                {item.snapshot.specialInstructions}
              </p>
            )}
          </div>
        ))}
      </div>

      {order.customerNotes && (
        <p className="mt-3 rounded-md border px-2 py-1.5 text-xs">{order.customerNotes}</p>
      )}
      {next && (
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,auto)_minmax(0,1fr)]">
          {isNew && (
            <Button type="button" variant="outline" onClick={() => onMarkSeen([order._id])}>
              Mark seen
            </Button>
          )}
          <Button
            type="button"
            className="gap-1.5"
            disabled={isBusy}
            onClick={() => onTransition(order._id, next.status)}
          >
            <CheckCircle2Icon className="size-4" />
            {next.label}
          </Button>
        </div>
      )}
    </article>
  );
}

function SignedOutState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold">Staff sign-in required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Kitchen access is limited to active merchant staff.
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

function KitchenSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-24 rounded-lg" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-96 min-w-[18rem] flex-1 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function formatMoney(money: { amount: number; currency: "PHP" }) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: money.currency,
    maximumFractionDigits: 2,
  }).format(money.amount);
}

function formatElapsed(milliseconds: number) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " ");
}

function seenOrdersStorageKey(storeId: Id<"stores">) {
  return `scan2order:kitchen:seen-orders:${storeId}`;
}

function playNewOrderTone() {
  const audioWindow = window as Window & {
    webkitAudioContext?: typeof globalThis.AudioContext;
  };
  const AudioContextCtor = globalThis.AudioContext || audioWindow.webkitAudioContext;

  if (!AudioContextCtor) return;

  const audio = new AudioContextCtor();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(880, audio.currentTime);
  oscillator.frequency.setValueAtTime(660, audio.currentTime + 0.12);
  gain.gain.setValueAtTime(0.001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.18, audio.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.32);

  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.34);
  oscillator.addEventListener("ended", () => void audio.close());
}
