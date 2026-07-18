"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { BarChart3Icon, DownloadIcon, RefreshCwIcon } from "lucide-react";
import { useEffect, useState } from "react";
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

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type Store = Doc<"stores">;
type ReportKind = "sales" | "top_items" | "orders_by_hour" | "summary";
type ReportView = {
  dailySales: Array<{
    period: string;
    orderCount: number;
    grossSales: { amount: number; currency: "PHP" };
  }>;
  topSellingItems: Array<{
    name: string;
    quantity: number;
    grossSales: { amount: number; currency: "PHP" };
  }>;
  ordersByHour: Array<{
    hour: number;
    orderCount: number;
    grossSales: { amount: number; currency: "PHP" };
  }>;
  summary: {
    orderCount: number;
    totalSales: { amount: number; currency: "PHP" };
    averageTicketSize: { amount: number; currency: "PHP" };
    averageKitchenPreparationMs: number;
    averageOrderCompletionMs: number;
    averageTableTurnoverMs: number;
    tableTurnoverCount: number;
  };
};

export default function ReportsPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const access = useQuery(
    api.scan2order.onboarding.getMyMerchantAccess,
    isAuthenticated ? {} : "skip",
  );
  const selectedAccess = access?.[0] ?? null;
  const stores = useQuery(
    api.scan2order.stores.list,
    selectedAccess ? { merchantId: selectedAccess.merchantId } : "skip",
  ) as Store[] | undefined;
  const latest = useQuery(
    api.scan2order.reports.latestResult,
    selectedAccess ? { merchantId: selectedAccess.merchantId } : "skip",
  ) as Doc<"reportResults"> | null | undefined;
  const [selectedStoreId, setSelectedStoreId] = useState<Id<"stores"> | "all">("all");
  const [startDate, setStartDate] = useState(defaultStartDate());
  const [endDate, setEndDate] = useState(defaultEndDate());
  const [jobId, setJobId] = useState<Id<"reportJobs"> | null>(null);
  const [reportKind, setReportKind] = useState<ReportKind>("sales");
  const requestGeneration = useMutation(api.scan2order.reports.requestGeneration);
  const activeJobId = jobId ?? latest?.reportJobId ?? null;
  const job = useQuery(api.scan2order.reports.getJob, jobId ? { reportJobId: jobId } : "skip");
  const generated = useQuery(
    api.scan2order.reports.getResult,
    jobId ? { reportJobId: jobId } : "skip",
  ) as Doc<"reportResults"> | null | undefined;
  const exportRows = useQuery(
    api.scan2order.reports.exportRows,
    activeJobId ? { reportJobId: activeJobId, report: reportKind } : "skip",
  ) as Record<string, string | number>[] | undefined;
  const result = (generated ?? latest) as Doc<"reportResults"> | null | undefined;
  const report = result?.result as ReportView | undefined;

  useEffect(() => {
    if (job?.status === "completed") {
      toast.success("Report generated.");
    }
    if (job?.status === "failed") {
      toast.error(job.error ?? "Report generation failed.");
    }
  }, [job?.error, job?.status]);

  async function generateReport() {
    if (!selectedAccess) return;

    setJobId(null);
    try {
      const nextJobId = await requestGeneration({
        merchantId: selectedAccess.merchantId,
        ...(selectedStoreId !== "all" ? { storeId: selectedStoreId } : {}),
        startAt: dateStart(startDate),
        endAt: dateEnd(endDate),
      });
      setJobId(nextJobId);
      toast.success("Report generation queued.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to generate report.");
    }
  }

  function downloadCsv() {
    if (!exportRows?.length) {
      toast.error("No export rows available.");
      return;
    }

    const headers = Object.keys(exportRows[0] ?? {});
    const rows = exportRows.map((row) =>
      headers.map((header) => csvCell(row[header] ?? "")).join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `scan2order-${reportKind}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  const isGenerating = job?.status === "queued" || job?.status === "running";

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <ReportsSkeleton />}
          {!isLoading && !isAuthenticated && (
            <EmptyState title="Sign in required" detail="Reports are private to merchant staff." />
          )}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState title="No report access" detail="Ask an owner to add your staff account." />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <BarChart3Icon className="size-3.5" />
                      Reports
                    </Badge>
                    <Badge variant="secondary">
                      {result ? `Generated ${formatDate(result.generatedAt)}` : "No snapshot yet"}
                    </Badge>
                  </div>
                  <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
                    Sales reports
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Generate report snapshots for sales, item velocity, hourly demand, and table
                    turnover.
                  </p>
                </div>
              </section>

              {!stores ? (
                <ReportsSkeleton />
              ) : (
                <>
                  <section className="grid gap-3 rounded-lg border p-4 md:grid-cols-[1fr_10rem_10rem_auto]">
                    <div className="grid gap-2">
                      <Label>Store</Label>
                      <select
                        value={selectedStoreId}
                        onChange={(event) =>
                          setSelectedStoreId(event.target.value as Id<"stores"> | "all")
                        }
                        className="h-9 rounded-md border bg-background px-3 text-sm"
                      >
                        <option value="all">All stores</option>
                        {stores.map((store) => (
                          <option key={store._id} value={store._id}>
                            {store.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-2">
                      <Label>Start</Label>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(event) => setStartDate(event.target.value)}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label>End</Label>
                      <Input
                        type="date"
                        value={endDate}
                        onChange={(event) => setEndDate(event.target.value)}
                      />
                    </div>
                    <Button className="self-end" onClick={generateReport} disabled={isGenerating}>
                      <RefreshCwIcon className="size-4" />
                      Generate
                    </Button>
                  </section>

                  {isGenerating && <Skeleton className="h-2 rounded-full" />}

                  {!report ? (
                    <EmptyState
                      title="No report snapshot"
                      detail="Generate a report after paid orders exist."
                    />
                  ) : (
                    <>
                      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric title="Orders" value={report.summary.orderCount.toString()} />
                        <Metric
                          title="Total sales"
                          value={formatMoney(report.summary.totalSales.amount)}
                        />
                        <Metric
                          title="Average ticket"
                          value={formatMoney(report.summary.averageTicketSize.amount)}
                        />
                        <Metric
                          title="Turnovers"
                          value={report.summary.tableTurnoverCount.toString()}
                        />
                      </section>

                      <section className="grid gap-4 xl:grid-cols-[1fr_22rem]">
                        <div className="rounded-lg border">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
                            <h2 className="text-base font-semibold tracking-normal">
                              {reportKindLabel(reportKind)}
                            </h2>
                            <div className="flex gap-2">
                              <select
                                value={reportKind}
                                onChange={(event) =>
                                  setReportKind(event.target.value as ReportKind)
                                }
                                className="h-9 rounded-md border bg-background px-3 text-sm"
                              >
                                <option value="sales">Sales</option>
                                <option value="top_items">Top items</option>
                                <option value="orders_by_hour">Orders by hour</option>
                                <option value="summary">Summary</option>
                              </select>
                              <Button variant="outline" onClick={downloadCsv}>
                                <DownloadIcon className="size-4" />
                                CSV
                              </Button>
                            </div>
                          </div>
                          <ReportRows report={report} kind={reportKind} />
                        </div>
                        <aside className="rounded-lg border p-4">
                          <h2 className="text-base font-semibold tracking-normal">
                            Kitchen timing
                          </h2>
                          <div className="mt-4 grid gap-3 text-sm">
                            <TimingRow
                              label="Average prep"
                              value={formatDuration(report.summary.averageKitchenPreparationMs)}
                            />
                            <TimingRow
                              label="Average completion"
                              value={formatDuration(report.summary.averageOrderCompletionMs)}
                            />
                            <TimingRow
                              label="Average turnover"
                              value={formatDuration(report.summary.averageTableTurnoverMs)}
                            />
                          </div>
                        </aside>
                      </section>
                    </>
                  )}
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
              <BreadcrumbPage>Reports</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function ReportRows({ report, kind }: { report: ReportView; kind: ReportKind }) {
  if (kind === "top_items") {
    return (
      <Rows
        rows={report.topSellingItems.slice(0, 20).map((item) => ({
          label: item.name,
          detail: `${item.quantity} sold`,
          value: formatMoney(item.grossSales.amount),
        }))}
      />
    );
  }

  if (kind === "orders_by_hour") {
    return (
      <Rows
        rows={report.ordersByHour
          .filter((row) => row.orderCount > 0)
          .map((row) => ({
            label: `${row.hour.toString().padStart(2, "0")}:00`,
            detail: `${row.orderCount} orders`,
            value: formatMoney(row.grossSales.amount),
          }))}
      />
    );
  }

  if (kind === "summary") {
    return (
      <Rows
        rows={[
          {
            label: "Orders",
            detail: "Eligible paid or closed orders",
            value: report.summary.orderCount.toString(),
          },
          {
            label: "Total sales",
            detail: "Gross sales",
            value: formatMoney(report.summary.totalSales.amount),
          },
          {
            label: "Average ticket",
            detail: "Per order",
            value: formatMoney(report.summary.averageTicketSize.amount),
          },
        ]}
      />
    );
  }

  return (
    <Rows
      rows={report.dailySales.map((row) => ({
        label: row.period,
        detail: `${row.orderCount} orders`,
        value: formatMoney(row.grossSales.amount),
      }))}
    />
  );
}

function Rows({ rows }: { rows: Array<{ label: string; detail: string; value: string }> }) {
  if (rows.length === 0) {
    return (
      <div className="px-4 py-10 text-center text-sm text-muted-foreground">
        No rows for this report.
      </div>
    );
  }

  return (
    <div className="divide-y">
      {rows.map((row) => (
        <div
          key={`${row.label}-${row.detail}`}
          className="flex items-center justify-between gap-3 px-4 py-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{row.label}</p>
            <p className="truncate text-xs text-muted-foreground">{row.detail}</p>
          </div>
          <p className="shrink-0 text-sm font-medium">{row.value}</p>
        </div>
      ))}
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

function TimingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function ReportsSkeleton() {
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

function defaultStartDate() {
  const date = new Date();
  date.setDate(date.getDate() - 30);
  return date.toISOString().slice(0, 10);
}

function defaultEndDate() {
  return new Date().toISOString().slice(0, 10);
}

function dateStart(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return date.getTime();
}

function dateEnd(value: string) {
  const date = new Date(`${value}T23:59:59.999`);
  return date.getTime();
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(timestamp);
}

function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(amount);
}

function formatDuration(ms: number) {
  if (!ms) return "0m";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function reportKindLabel(kind: ReportKind) {
  if (kind === "top_items") return "Top selling items";
  if (kind === "orders_by_hour") return "Orders by hour";
  if (kind === "summary") return "Summary export";
  return "Daily sales";
}

function csvCell(value: string | number) {
  const text = String(value);
  if (!/[",\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}
