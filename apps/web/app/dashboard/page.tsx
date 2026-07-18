"use client";

import { useConvexAuth, useQuery } from "convex/react";
import {
  ArrowUpRightIcon,
  BadgeCheckIcon,
  Building2Icon,
  ChefHatIcon,
  Clock3Icon,
  ReceiptTextIcon,
  StoreIcon,
  UtensilsIcon,
} from "lucide-react";
import { Link } from "next-view-transitions";
import { useEffect, useMemo, useState } from "react";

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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";
import type React from "react";

type MerchantAccess = Doc<"staff">;
type Store = Doc<"stores">;

export default function Page() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const access = useQuery(
    api.scan2order.onboarding.getMyMerchantAccess,
    isAuthenticated ? {} : "skip",
  );
  const [selectedMerchantId, setSelectedMerchantId] = useState<Id<"merchants"> | null>(null);
  const [selectedStoreId, setSelectedStoreId] = useState<Id<"stores"> | "all">("all");

  const selectedAccess = useMemo(() => {
    if (!access?.length) return null;
    return access.find((entry) => entry.merchantId === selectedMerchantId) ?? access[0];
  }, [access, selectedMerchantId]);

  useEffect(() => {
    if (!selectedMerchantId && access?.[0]) {
      setSelectedMerchantId(access[0].merchantId);
    }
  }, [access, selectedMerchantId]);

  useEffect(() => {
    setSelectedStoreId("all");
  }, [selectedAccess?.merchantId]);

  const stores = useQuery(
    api.scan2order.stores.list,
    selectedAccess ? { merchantId: selectedAccess.merchantId } : "skip",
  );
  const overview = useQuery(
    api.scan2order.dashboard.merchantOverview,
    selectedAccess
      ? {
          merchantId: selectedAccess.merchantId,
          ...(selectedStoreId !== "all" ? { storeId: selectedStoreId } : {}),
        }
      : "skip",
  );

  const selectedStoreName =
    selectedStoreId === "all"
      ? "All stores"
      : (stores?.find((store) => store._id === selectedStoreId)?.name ?? "Selected store");

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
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
                  <BreadcrumbPage>Scan2Order Dashboard</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <DashboardSkeleton />}
          {!isLoading && !isAuthenticated && <SignedOutState />}
          {isAuthenticated && access && access.length === 0 && <OnboardingState />}
          {isAuthenticated && selectedAccess && (
            <>
              <DashboardHeader
                access={access ?? []}
                selectedAccess={selectedAccess}
                selectedStoreName={selectedStoreName}
                stores={stores}
                selectedStoreId={selectedStoreId}
                onMerchantChange={setSelectedMerchantId}
                onStoreChange={setSelectedStoreId}
              />

              {!overview ? (
                <DashboardSkeleton />
              ) : (
                <>
                  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <MetricCard
                      title="Today's sales"
                      value={formatMoney(overview.todaysSales)}
                      detail="Paid and closed orders"
                      icon={<ReceiptTextIcon className="size-4" />}
                    />
                    <MetricCard
                      title="Active orders"
                      value={overview.activeOrders.toString()}
                      detail="Submitted through ready"
                      icon={<ChefHatIcon className="size-4" />}
                    />
                    <MetricCard
                      title="Active tables"
                      value={overview.activeTables.toString()}
                      detail="Occupied or pending payment"
                      icon={<UtensilsIcon className="size-4" />}
                    />
                    <MetricCard
                      title="Subscription"
                      value={formatPlan(overview.subscriptionStatus?.plan)}
                      detail={formatSubscriptionDetail(overview.subscriptionStatus)}
                      icon={<BadgeCheckIcon className="size-4" />}
                    />
                  </section>

                  <section className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
                    <Card className="rounded-lg">
                      <CardHeader>
                        <CardTitle>Revenue trend</CardTitle>
                        <CardDescription>Last 30 days of paid restaurant sales</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {overview.revenueTrends.length === 0 ? (
                          <EmptyPanel
                            icon={<Clock3Icon className="size-4" />}
                            title="No paid orders yet"
                            description="Sales will appear here as soon as cashier payments close orders."
                          />
                        ) : (
                          <div className="space-y-3">
                            {overview.revenueTrends.slice(-10).map((day) => (
                              <TrendRow key={day.date} date={day.date} amount={day.sales.amount} />
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="rounded-lg">
                      <CardHeader>
                        <CardTitle>Popular items</CardTitle>
                        <CardDescription>Top items from today&apos;s paid orders</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {overview.popularItems.length === 0 ? (
                          <EmptyPanel
                            icon={<StoreIcon className="size-4" />}
                            title="Waiting for item sales"
                            description="Menu winners will surface once orders are paid today."
                          />
                        ) : (
                          <div className="space-y-2">
                            {overview.popularItems.map((item, index) => (
                              <div
                                key={item.name}
                                className="flex items-center justify-between rounded-md border px-3 py-2"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-medium">
                                    {index + 1}
                                  </span>
                                  <span className="truncate text-sm font-medium">{item.name}</span>
                                </div>
                                <Badge variant="secondary">{item.quantity} sold</Badge>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </section>

                  <SetupPrompts setupState={overview.setupState} />
                </>
              )}
            </>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function DashboardHeader({
  access,
  selectedAccess,
  selectedStoreName,
  stores,
  selectedStoreId,
  onMerchantChange,
  onStoreChange,
}: {
  access: MerchantAccess[];
  selectedAccess: MerchantAccess;
  selectedStoreName: string;
  stores: Store[] | undefined;
  selectedStoreId: Id<"stores"> | "all";
  onMerchantChange: (merchantId: Id<"merchants">) => void;
  onStoreChange: (storeId: Id<"stores"> | "all") => void;
}) {
  return (
    <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <Building2Icon className="size-3.5" />
            {formatRole(selectedAccess.role)}
          </Badge>
          <Badge variant="secondary">{selectedStoreName}</Badge>
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-normal md:text-3xl">
            Restaurant operations
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Live sales, orders, tables, and setup health for Philippine QR ordering.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        {access.length > 1 && (
          <select
            value={selectedAccess.merchantId}
            onChange={(event) => onMerchantChange(event.target.value as Id<"merchants">)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
            aria-label="Select merchant"
          >
            {access.map((entry) => (
              <option key={entry._id} value={entry.merchantId}>
                {entry.email}
              </option>
            ))}
          </select>
        )}

        <select
          value={selectedStoreId}
          onChange={(event) => onStoreChange(event.target.value as Id<"stores"> | "all")}
          className="h-9 rounded-md border bg-background px-3 text-sm"
          aria-label="Select store"
          disabled={!stores}
        >
          <option value="all">All stores</option>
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

function MetricCard({
  title,
  value,
  detail,
  icon,
}: {
  title: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="rounded-lg">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <div className="text-muted-foreground">{icon}</div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold">{value}</div>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}

function TrendRow({ date, amount }: { date: string; amount: number }) {
  const maxDisplayAmount = 25000;
  const width = Math.max(4, Math.min(100, (amount / maxDisplayAmount) * 100));

  return (
    <div className="grid gap-2 sm:grid-cols-[8rem_1fr_7rem] sm:items-center">
      <span className="text-sm text-muted-foreground">{formatDate(date)}</span>
      <div className="h-2 rounded-full bg-muted">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
      <span className="text-sm font-medium sm:text-right">
        {formatMoney({ amount, currency: "PHP" })}
      </span>
    </div>
  );
}

function SetupPrompts({
  setupState,
}: {
  setupState: { hasStores: boolean; hasTables: boolean; hasOrders: boolean };
}) {
  const prompts = [
    {
      complete: setupState.hasStores,
      title: "Create your first store",
      description: "Add branch details, operating hours, and contact information.",
      href: "/stores",
      action: "Open stores",
    },
    {
      complete: setupState.hasTables,
      title: "Add dining tables",
      description: "Generate secure QR links for customer table sessions.",
      href: "/tables",
      action: "Manage tables",
    },
    {
      complete: setupState.hasOrders,
      title: "Submit a test order",
      description: "Walk through customer ordering, kitchen prep, and cashier settlement.",
      href: "/tables",
      action: "Get QR link",
    },
  ];

  return (
    <section className="grid gap-3 md:grid-cols-3">
      {prompts.map((prompt) => (
        <div
          key={prompt.title}
          className={cn(
            "rounded-lg border p-4",
            prompt.complete ? "bg-muted/35" : "border-primary/30 bg-primary/5",
          )}
        >
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md",
                prompt.complete
                  ? "bg-muted text-muted-foreground"
                  : "bg-primary text-primary-foreground",
              )}
            >
              {prompt.complete ? (
                <BadgeCheckIcon className="size-4" />
              ) : (
                <ArrowUpRightIcon className="size-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-medium">{prompt.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{prompt.description}</p>
              {!prompt.complete && (
                <Button asChild variant="link" className="mt-2 h-auto p-0 text-sm">
                  <Link href={prompt.href}>{prompt.action}</Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

function SignedOutState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold">Staff sign-in required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Dashboard access is limited to active merchant staff.
        </p>
        <Button asChild className="mt-5">
          <Link href="/sign-in">Go to sign in</Link>
        </Button>
      </div>
    </div>
  );
}

function OnboardingState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold">No merchant access yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create a merchant profile and first store before opening operational dashboards.
        </p>
        <Button asChild className="mt-5">
          <Link href="/sign-up">Start onboarding</Link>
        </Button>
      </div>
    </div>
  );
}

function EmptyPanel({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-44 items-center justify-center rounded-lg border border-dashed p-6 text-center">
      <div className="max-w-xs">
        <div className="mx-auto flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
          {icon}
        </div>
        <h3 className="mt-3 text-sm font-medium">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-72" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-lg" />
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

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
  }).format(new Date(`${date}T00:00:00+08:00`));
}

function formatRole(role: MerchantAccess["role"]) {
  return role
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatPlan(plan?: string) {
  if (!plan) return "No plan";
  return plan
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatSubscriptionDetail(
  subscription: {
    status: string;
    trialEndsAt?: number;
    currentPeriodEndsAt?: number;
  } | null,
) {
  if (!subscription) return "Subscription setup needed";

  const date = subscription.trialEndsAt ?? subscription.currentPeriodEndsAt;
  if (!date) return formatPlan(subscription.status);

  return `${formatPlan(subscription.status)} until ${new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)}`;
}
