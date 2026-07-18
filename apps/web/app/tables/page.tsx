"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  ArchiveIcon,
  CheckCircle2Icon,
  DownloadIcon,
  PrinterIcon,
  QrCodeIcon,
  RefreshCcwIcon,
  StoreIcon,
  TablePropertiesIcon,
  XCircleIcon,
} from "lucide-react";
import { Link } from "next-view-transitions";
import { useEffect, useMemo, useState } from "react";
import QRCode from "react-qr-code";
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
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type Store = Doc<"stores">;
type DiningTable = Doc<"tables">;

export default function TablesPage() {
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

  const tables = useQuery(
    api.scan2order.tables.list,
    selectedStoreId ? { storeId: selectedStoreId } : "skip",
  ) as DiningTable[] | undefined;
  const selectedStore = stores?.find((store) => store._id === selectedStoreId) ?? null;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <TablesSkeleton />}
          {!isLoading && !isAuthenticated && <SignedOutState />}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No table access"
              detail="Ask an owner to add your staff account to a merchant."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <TablesHeader
                stores={stores}
                selectedStoreId={selectedStoreId}
                onStoreChange={setSelectedStoreId}
                tableCount={tables?.length ?? 0}
              />
              {!stores || !tables ? (
                <TablesSkeleton />
              ) : stores.length === 0 || !selectedStore ? (
                <EmptyState
                  title="No active stores"
                  detail="Create a store before adding tables and QR codes."
                />
              ) : (
                <TablesWorkspace store={selectedStore} tables={tables} />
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
              <BreadcrumbPage>Table QR management</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function TablesHeader({
  stores,
  selectedStoreId,
  onStoreChange,
  tableCount,
}: {
  stores: Store[] | undefined;
  selectedStoreId: Id<"stores"> | null;
  onStoreChange: (storeId: Id<"stores">) => void;
  tableCount: number;
}) {
  return (
    <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <TablePropertiesIcon className="size-3.5" />
            Tables
          </Badge>
          <Badge variant="secondary">{tableCount} active QR codes</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
          Tables and QR codes
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Create dining tables, monitor their live status, and print customer QR codes.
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

function TablesWorkspace({ store, tables }: { store: Store; tables: DiningTable[] }) {
  const createTable = useMutation(api.scan2order.tables.create);
  const updateTable = useMutation(api.scan2order.tables.update);
  const disableTable = useMutation(api.scan2order.tables.disable);
  const markAvailable = useMutation(api.scan2order.tables.markAvailable);
  const archiveTable = useMutation(api.scan2order.tables.archive);
  const regenerateQr = useMutation(api.scan2order.tables.regenerateQr);
  const [newTableName, setNewTableName] = useState("");
  const [selectedTableId, setSelectedTableId] = useState<Id<"tables"> | null>(null);
  const [selectedPrintIds, setSelectedPrintIds] = useState<Set<string>>(new Set());
  const [busyTableId, setBusyTableId] = useState<Id<"tables"> | "new" | null>(null);

  const selectedTable = useMemo(
    () => tables.find((table) => table._id === selectedTableId) ?? tables[0] ?? null,
    [tables, selectedTableId],
  );
  const printableTables = tables.filter((table) => selectedPrintIds.has(table._id));

  useEffect(() => {
    const firstTable = tables[0];
    if (
      firstTable &&
      (!selectedTableId || !tables.some((table) => table._id === selectedTableId))
    ) {
      setSelectedTableId(firstTable._id);
    }
  }, [selectedTableId, tables]);

  async function handleCreateTable() {
    const name = newTableName.trim();

    if (!name) {
      toast.error("Enter a table name.");
      return;
    }

    setBusyTableId("new");
    try {
      const result = await createTable({ storeId: store._id, name });
      setNewTableName("");
      setSelectedTableId(result.tableId);
      toast.success("Table created.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create table.");
    } finally {
      setBusyTableId(null);
    }
  }

  async function renameTable(table: DiningTable) {
    const name = window.prompt("Table name", table.name)?.trim();

    if (!name || name === table.name) return;

    await runTableAction(
      table._id,
      () => updateTable({ tableId: table._id, name }),
      "Table renamed.",
    );
  }

  async function runTableAction(
    tableId: Id<"tables">,
    action: () => Promise<unknown>,
    success: string,
  ) {
    setBusyTableId(tableId);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update table.");
    } finally {
      setBusyTableId(null);
    }
  }

  function togglePrintSelection(tableId: Id<"tables">, checked: boolean) {
    setSelectedPrintIds((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(tableId);
      } else {
        next.delete(tableId);
      }
      return next;
    });
  }

  function printSelected() {
    if (printableTables.length === 0) {
      toast.error("Select at least one table to print.");
      return;
    }

    window.print();
  }

  return (
    <>
      <section className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          <div className="rounded-lg border bg-background p-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="grid gap-2">
                <Label htmlFor="new-table-name">New table</Label>
                <Input
                  id="new-table-name"
                  value={newTableName}
                  onChange={(event) => setNewTableName(event.target.value)}
                  placeholder="Table 6"
                />
              </div>
              <Button
                type="button"
                className="self-end"
                disabled={busyTableId === "new"}
                onClick={handleCreateTable}
              >
                Create table
              </Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {tables.length === 0 && (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground md:col-span-2 2xl:col-span-3">
                No tables yet.
              </div>
            )}
            {tables.map((table) => (
              <TableTile
                key={table._id}
                table={table}
                isSelected={selectedTable?._id === table._id}
                isPrintSelected={selectedPrintIds.has(table._id)}
                isBusy={busyTableId === table._id}
                onSelect={() => setSelectedTableId(table._id)}
                onPrintSelect={(checked) => togglePrintSelection(table._id, checked)}
                onRename={() => void renameTable(table)}
                onDisable={() =>
                  void runTableAction(
                    table._id,
                    () => disableTable({ tableId: table._id }),
                    "Table disabled.",
                  )
                }
                onAvailable={() =>
                  void runTableAction(
                    table._id,
                    () => markAvailable({ tableId: table._id }),
                    "Table marked available.",
                  )
                }
                onRegenerate={() =>
                  void runTableAction(
                    table._id,
                    () => regenerateQr({ tableId: table._id }),
                    "QR code regenerated.",
                  )
                }
                onArchive={() =>
                  void runTableAction(
                    table._id,
                    () => archiveTable({ tableId: table._id }),
                    "Table archived.",
                  )
                }
              />
            ))}
          </div>
        </div>

        <QrPanel
          table={selectedTable}
          selectedPrintCount={printableTables.length}
          onPrint={printSelected}
        />
      </section>

      <BulkPrintSheet store={store} tables={printableTables} />
    </>
  );
}

function TableTile({
  table,
  isSelected,
  isPrintSelected,
  isBusy,
  onSelect,
  onPrintSelect,
  onRename,
  onDisable,
  onAvailable,
  onRegenerate,
  onArchive,
}: {
  table: DiningTable;
  isSelected: boolean;
  isPrintSelected: boolean;
  isBusy: boolean;
  onSelect: () => void;
  onPrintSelect: (checked: boolean) => void;
  onRename: () => void;
  onDisable: () => void;
  onAvailable: () => void;
  onRegenerate: () => void;
  onArchive: () => void;
}) {
  const canDisable = table.status !== "disabled";
  const canMarkAvailable = table.status === "disabled";

  return (
    <div
      className={cn(
        "rounded-lg border bg-background p-4 transition-colors",
        isSelected && "border-primary bg-primary/5",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <button type="button" className="min-w-0 text-left" onClick={onSelect}>
          <h2 className="truncate text-base font-semibold">{table.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{formatStatus(table.status)}</p>
        </button>
        <Badge variant={statusVariant(table.status)}>{formatStatus(table.status)}</Badge>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Checkbox
          id={`print-${table._id}`}
          checked={isPrintSelected}
          onCheckedChange={(checked) => onPrintSelect(checked === true)}
        />
        <Label htmlFor={`print-${table._id}`} className="text-sm">
          Include in print
        </Label>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={onRename}>
          Rename
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={onRegenerate}>
          <RefreshCcwIcon className="size-4" />
          QR
        </Button>
        {canMarkAvailable ? (
          <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={onAvailable}>
            <CheckCircle2Icon className="size-4" />
            Enable
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy || !canDisable}
            onClick={onDisable}
          >
            <XCircleIcon className="size-4" />
            Disable
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={onArchive}>
          <ArchiveIcon className="size-4" />
          Archive
        </Button>
      </div>
    </div>
  );
}

function QrPanel({
  table,
  selectedPrintCount,
  onPrint,
}: {
  table: DiningTable | null;
  selectedPrintCount: number;
  onPrint: () => void;
}) {
  if (!table) {
    return (
      <aside className="rounded-lg border border-dashed p-6 text-center">
        <QrCodeIcon className="mx-auto size-8 text-muted-foreground" />
        <h2 className="mt-3 text-lg font-semibold">No QR selected</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Create or select a table to preview its QR code.
        </p>
      </aside>
    );
  }

  return (
    <aside className="rounded-lg border bg-background p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{table.name}</h2>
          <p className="text-sm text-muted-foreground">Customer QR preview</p>
        </div>
        <Badge variant={statusVariant(table.status)}>{formatStatus(table.status)}</Badge>
      </div>

      <div className="mt-4 rounded-lg border bg-white p-4">
        <QrCode
          id={`qr-preview-${table._id}`}
          value={table.qrUrl}
          title={`QR code for ${table.name}`}
          className="mx-auto size-64"
        />
      </div>

      <div className="mt-4 rounded-md bg-muted/45 p-3 text-xs break-all text-muted-foreground">
        {table.qrUrl}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          className="gap-1.5"
          onClick={() => downloadQrPng(`qr-preview-${table._id}`, `${slugify(table.name)}-qr.png`)}
        >
          <DownloadIcon className="size-4" />
          PNG
        </Button>
        <Button type="button" className="gap-1.5" onClick={onPrint}>
          <PrinterIcon className="size-4" />
          Print {selectedPrintCount > 0 ? selectedPrintCount : ""}
        </Button>
      </div>
    </aside>
  );
}

function BulkPrintSheet({ store, tables }: { store: Store; tables: DiningTable[] }) {
  return (
    <section className="thermal-print-root hidden print:block">
      {tables.map((table) => (
        <div
          key={table._id}
          className="thermal-print-page break-inside-avoid p-2 text-center font-mono text-black"
        >
          <p className="text-sm font-semibold uppercase">{store.name}</p>
          <p className="mt-1 text-xs">{table.name}</p>
          <QrCode
            id={`qr-print-${table._id}`}
            value={table.qrUrl}
            title={`QR code for ${table.name}`}
            className="mx-auto mt-3 size-56"
          />
          <p className="mt-3 text-xs font-semibold">SCAN TO ORDER</p>
          <p className="mt-1 text-[10px] leading-tight break-all">{table.qrUrl}</p>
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
          Table management is limited to active merchant staff.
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

function TablesSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-24 rounded-lg" />
      <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-48 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-[34rem] rounded-lg" />
      </div>
    </div>
  );
}

function statusVariant(status: DiningTable["status"]) {
  if (status === "available") return "secondary";
  if (status === "occupied" || status === "pending_payment") return "default";
  return "outline";
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " ");
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function QrCode({
  id,
  value,
  title,
  className,
}: {
  id: string;
  value: string;
  title: string;
  className?: string;
}) {
  return (
    <QRCode
      id={id}
      value={value}
      title={title}
      className={className}
      bgColor="#ffffff"
      fgColor="#000000"
      level="L"
    />
  );
}

function downloadQrPng(svgId: string, filename: string) {
  const svg = document.getElementById(svgId);

  if (!(svg instanceof SVGElement)) {
    toast.error("Unable to find QR code.");
    return;
  }

  const serializedSvg = new XMLSerializer().serializeToString(svg);
  const svgBlob = new Blob([serializedSvg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  const image = new Image();

  image.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 720;
    const context = canvas.getContext("2d");

    if (!context) {
      URL.revokeObjectURL(url);
      toast.error("Unable to generate QR image.");
      return;
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);

    const anchor = document.createElement("a");
    anchor.href = canvas.toDataURL("image/png");
    anchor.download = filename;
    anchor.click();
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    toast.error("Unable to generate QR image.");
  };
  image.src = url;
}
