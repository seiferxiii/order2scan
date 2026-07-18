"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Building2Icon, CircleDollarSignIcon, LifeBuoyIcon, ShieldCheckIcon } from "lucide-react";
import { useState } from "react";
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
import { Textarea } from "@repo/ui/components/ui/textarea";

import type { Doc } from "@repo/backend/convex/_generated/dataModel";

type MerchantRow = {
  merchant: Doc<"merchants">;
  subscription: Doc<"subscriptions"> | null;
  activeStoreCount: number;
};

type PlatformAnalytics = {
  activeMerchants: number;
  activeStores: number;
  totalOrders: number;
  paidOrderRevenue: { amount: number; currency: "PHP" };
  mrr: { amount: number; currency: "PHP" };
  arr: { amount: number; currency: "PHP" };
};

export default function PlatformPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const analytics = useQuery(api.scan2order.platform.analytics, isAuthenticated ? {} : "skip") as
    | PlatformAnalytics
    | undefined;
  const merchants = useQuery(
    api.scan2order.platform.listMerchants,
    isAuthenticated ? {} : "skip",
  ) as MerchantRow[] | undefined;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <PlatformSkeleton />}
          {!isLoading && !isAuthenticated && (
            <EmptyState title="Sign in required" detail="Platform administration is private." />
          )}
          {isAuthenticated && (
            <>
              <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <ShieldCheckIcon className="size-3.5" />
                      Platform
                    </Badge>
                    <Badge variant="secondary">Admin only</Badge>
                  </div>
                  <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
                    Platform administration
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Review merchants, subscription posture, revenue, and support notes.
                  </p>
                </div>
              </section>

              {!analytics || !merchants ? (
                <PlatformSkeleton />
              ) : (
                <>
                  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric title="Active merchants" value={analytics.activeMerchants.toString()} />
                    <Metric title="Active stores" value={analytics.activeStores.toString()} />
                    <Metric title="Total orders" value={analytics.totalOrders.toString()} />
                    <Metric title="MRR" value={formatMoney(analytics.mrr.amount)} />
                  </section>

                  <section className="rounded-lg border">
                    <div className="grid grid-cols-[1.2fr_0.8fr_0.7fr_1fr] gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-medium text-muted-foreground uppercase">
                      <span>Merchant</span>
                      <span>Status</span>
                      <span>Stores</span>
                      <span>Support</span>
                    </div>
                    <div className="divide-y">
                      {merchants.map((row) => (
                        <MerchantRow key={row.merchant._id} row={row} />
                      ))}
                    </div>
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
              <BreadcrumbPage>Platform admin</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function MerchantRow({ row }: { row: MerchantRow }) {
  const addSupportNote = useMutation(api.scan2order.platform.addSupportNote);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function saveNote() {
    if (!note.trim()) {
      toast.error("Support note is empty.");
      return;
    }

    setIsSaving(true);
    try {
      await addSupportNote({ merchantId: row.merchant._id, note });
      setNote("");
      toast.success("Support note added.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to add support note.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="grid gap-3 px-4 py-3 lg:grid-cols-[1.2fr_0.8fr_0.7fr_1fr]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Building2Icon className="size-4 shrink-0 text-muted-foreground" />
          <p className="truncate text-sm font-medium">{row.merchant.name}</p>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">{row.merchant.contactEmail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{formatPlan(row.merchant.status)}</Badge>
        {row.subscription && <Badge variant="outline">{formatPlan(row.subscription.plan)}</Badge>}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <CircleDollarSignIcon className="size-4 text-muted-foreground" />
        <span>{row.activeStoreCount} active</span>
      </div>
      <div className="grid gap-2">
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="min-h-16"
          placeholder="Support note"
        />
        <Button variant="outline" onClick={saveNote} disabled={isSaving}>
          <LifeBuoyIcon className="size-4" />
          Add note
        </Button>
      </div>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-2 text-2xl font-semibold tracking-normal">{value}</p>
    </div>
  );
}

function PlatformSkeleton() {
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

function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(amount);
}

function formatPlan(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
