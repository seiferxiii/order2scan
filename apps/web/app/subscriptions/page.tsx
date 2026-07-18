"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { BadgeCheckIcon, Building2Icon, TablePropertiesIcon, UsersIcon } from "lucide-react";

import { AppSidebar } from "@/features/dashboard/components/app-sidebar";
import { api } from "@repo/backend/convex/_generated/api";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@repo/ui/components/ui/breadcrumb";
import { Progress } from "@repo/ui/components/ui/progress";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

import type { Doc } from "@repo/backend/convex/_generated/dataModel";
import type React from "react";

type SubscriptionPayload = {
  subscription: Doc<"subscriptions">;
  usage: {
    stores: number;
    tables: number;
    staff: number;
  };
  warnings: Array<{
    resource: string;
    current: number;
    limit: number;
    level: "near_limit" | "reached";
  }>;
};

export default function SubscriptionsPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const access = useQuery(
    api.scan2order.onboarding.getMyMerchantAccess,
    isAuthenticated ? {} : "skip",
  );
  const selectedAccess = access?.[0] ?? null;
  const subscription = useQuery(
    api.scan2order.subscriptions.getForMerchant,
    selectedAccess ? { merchantId: selectedAccess.merchantId } : "skip",
  ) as SubscriptionPayload | undefined;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <SubscriptionSkeleton />}
          {!isLoading && !isAuthenticated && (
            <EmptyState title="Sign in required" detail="Subscription usage is private." />
          )}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No subscription access"
              detail="Ask an owner to add your staff account to a merchant."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <BadgeCheckIcon className="size-3.5" />
                      Subscription
                    </Badge>
                    {subscription && (
                      <Badge variant="secondary">
                        {formatPlan(subscription.subscription.plan)}
                      </Badge>
                    )}
                  </div>
                  <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
                    Subscription and usage
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Track branch, table, and staff limits before operations run into hard stops.
                  </p>
                </div>
              </section>

              {!subscription ? (
                <SubscriptionSkeleton />
              ) : (
                <>
                  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <PlanMetric
                      title="Status"
                      value={formatPlan(subscription.subscription.status)}
                      detail={formatSubscriptionDate(subscription.subscription)}
                    />
                    <PlanMetric
                      title="Add-on tables"
                      value={subscription.subscription.addOns.additionalTables.toString()}
                      detail="Manual subscription add-on"
                    />
                    <PlanMetric
                      title="Add-on branches"
                      value={subscription.subscription.addOns.additionalBranches.toString()}
                      detail="Manual subscription add-on"
                    />
                    <PlanMetric
                      title="Add-on staff"
                      value={subscription.subscription.addOns.additionalStaff.toString()}
                      detail="Manual subscription add-on"
                    />
                  </section>

                  <section className="grid gap-4 xl:grid-cols-[1fr_22rem]">
                    <div className="grid gap-3">
                      <UsageRow
                        icon={<Building2Icon className="size-4" />}
                        label="Stores"
                        current={subscription.usage.stores}
                        baseLimit={subscription.subscription.limits.stores}
                        addOn={subscription.subscription.addOns.additionalBranches}
                      />
                      <UsageRow
                        icon={<TablePropertiesIcon className="size-4" />}
                        label="Tables"
                        current={subscription.usage.tables}
                        baseLimit={subscription.subscription.limits.tables}
                        addOn={subscription.subscription.addOns.additionalTables}
                      />
                      <UsageRow
                        icon={<UsersIcon className="size-4" />}
                        label="Staff"
                        current={subscription.usage.staff}
                        baseLimit={subscription.subscription.limits.staff}
                        addOn={subscription.subscription.addOns.additionalStaff}
                      />
                    </div>

                    <aside className="rounded-lg border p-4">
                      <h2 className="text-base font-semibold tracking-normal">Limit warnings</h2>
                      <div className="mt-4 grid gap-2">
                        {subscription.warnings.map((warning) => (
                          <div
                            key={warning.resource}
                            className="rounded-md border px-3 py-2 text-sm"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-medium capitalize">{warning.resource}</span>
                              <Badge
                                variant={warning.level === "reached" ? "destructive" : "secondary"}
                              >
                                {warning.level === "reached" ? "Reached" : "Near"}
                              </Badge>
                            </div>
                            <p className="mt-1 text-muted-foreground">
                              {warning.current} of {warning.limit} used.
                            </p>
                          </div>
                        ))}
                        {subscription.warnings.length === 0 && (
                          <p className="rounded-md border px-3 py-6 text-center text-sm text-muted-foreground">
                            No usage warnings.
                          </p>
                        )}
                      </div>
                    </aside>
                  </section>
                </>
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
              <BreadcrumbPage>Subscriptions</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function UsageRow({
  icon,
  label,
  current,
  baseLimit,
  addOn,
}: {
  icon: React.ReactNode;
  label: string;
  current: number;
  baseLimit?: number;
  addOn: number;
}) {
  const limit = baseLimit === undefined ? undefined : baseLimit + addOn;
  const value = limit === undefined ? 0 : Math.min((current / Math.max(limit, 1)) * 100, 100);

  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {icon}
          <h2 className="text-base font-semibold tracking-normal">{label}</h2>
        </div>
        <Badge variant="secondary">
          {current} / {limit ?? "Unlimited"}
        </Badge>
      </div>
      <Progress value={value} className="mt-4" />
    </div>
  );
}

function PlanMetric({ title, value, detail }: { title: string; value: string; detail: string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-2 text-2xl font-semibold tracking-normal">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function SubscriptionSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-20 rounded-lg" />
      <Skeleton className="h-96 rounded-lg" />
    </div>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="flex min-h-[22rem] items-center justify-center rounded-lg border border-dashed p-8 text-center">
      <div>
        <h1 className="text-lg font-semibold tracking-normal">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
      </div>
    </section>
  );
}

function formatPlan(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatSubscriptionDate(subscription: Doc<"subscriptions">) {
  const timestamp = subscription.trialEndsAt ?? subscription.currentPeriodEndsAt;
  if (!timestamp) return "No end date set";
  return `Until ${new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp)}`;
}
