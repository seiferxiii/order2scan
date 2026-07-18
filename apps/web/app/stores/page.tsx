"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { ArchiveIcon, Building2Icon, SaveIcon, StoreIcon } from "lucide-react";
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
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type MerchantAccess = Doc<"staff">;
type Store = Doc<"stores">;

type StoreFormState = {
  name: string;
  slug: string;
  address: string;
  contactNumber: string;
  logoUrl: string;
  logoAlt: string;
};

const emptyStoreForm: StoreFormState = {
  name: "",
  slug: "",
  address: "",
  contactNumber: "",
  logoUrl: "",
  logoAlt: "",
};

export default function StoresPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const access = useQuery(
    api.scan2order.onboarding.getMyMerchantAccess,
    isAuthenticated ? {} : "skip",
  );
  const [selectedMerchantId, setSelectedMerchantId] = useState<Id<"merchants"> | null>(null);
  const selectedAccess = useMemo(() => {
    if (!access?.length) return null;
    return access.find((entry) => entry.merchantId === selectedMerchantId) ?? access[0];
  }, [access, selectedMerchantId]);

  useEffect(() => {
    if (!selectedMerchantId && access?.[0]) {
      setSelectedMerchantId(access[0].merchantId);
    }
  }, [access, selectedMerchantId]);

  const stores = useQuery(
    api.scan2order.stores.list,
    selectedAccess ? { merchantId: selectedAccess.merchantId } : "skip",
  ) as Store[] | undefined;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <StoresSkeleton />}
          {!isLoading && !isAuthenticated && <SignedOutState />}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No store access"
              detail="Create a merchant profile before managing branches."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <StoresHeader
                access={access ?? []}
                selectedAccess={selectedAccess}
                onMerchantChange={setSelectedMerchantId}
                storeCount={stores?.length ?? 0}
              />
              {!stores ? (
                <StoresSkeleton />
              ) : (
                <StoresWorkspace access={selectedAccess} stores={stores} />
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
              <BreadcrumbPage>Store management</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function StoresHeader({
  access,
  selectedAccess,
  onMerchantChange,
  storeCount,
}: {
  access: MerchantAccess[];
  selectedAccess: MerchantAccess;
  onMerchantChange: (merchantId: Id<"merchants">) => void;
  storeCount: number;
}) {
  return (
    <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <Building2Icon className="size-3.5" />
            Branches
          </Badge>
          <Badge variant="secondary">{storeCount} active stores</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
          Store management
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Add branches, update QR-facing store details, and archive inactive stores.
        </p>
      </div>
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
    </section>
  );
}

function StoresWorkspace({ access, stores }: { access: MerchantAccess; stores: Store[] }) {
  const createStore = useMutation(api.scan2order.stores.create);
  const updateStore = useMutation(api.scan2order.stores.update);
  const archiveStore = useMutation(api.scan2order.stores.archive);
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [selectedStoreId, setSelectedStoreId] = useState<Id<"stores"> | null>(null);
  const [form, setForm] = useState<StoreFormState>(emptyStoreForm);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedStore = stores.find((store) => store._id === selectedStoreId) ?? null;

  useEffect(() => {
    if (mode === "edit" && selectedStore) {
      setForm(storeToForm(selectedStore));
    }
  }, [mode, selectedStore]);

  function startCreate() {
    setMode("create");
    setSelectedStoreId(null);
    setForm(emptyStoreForm);
  }

  function startEdit(store: Store) {
    setMode("edit");
    setSelectedStoreId(store._id);
    setForm(storeToForm(store));
  }

  function updateField(field: keyof StoreFormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit() {
    if (!form.name.trim() || !form.slug.trim()) {
      toast.error("Store name and slug are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "create") {
        const storeId = await createStore({
          merchantId: access.merchantId,
          name: form.name,
          slug: form.slug,
          address: optionalValue(form.address),
          contactNumber: optionalValue(form.contactNumber),
          logo: logoValue(form),
        });
        setSelectedStoreId(storeId);
        setMode("edit");
        toast.success("Store created.");
      } else if (selectedStoreId) {
        await updateStore({
          storeId: selectedStoreId,
          name: form.name,
          slug: form.slug,
          address: optionalValue(form.address),
          contactNumber: optionalValue(form.contactNumber),
          logo: logoValue(form),
        });
        toast.success("Store updated.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save store.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleArchive(store: Store) {
    setIsSubmitting(true);
    try {
      await archiveStore({ storeId: store._id });
      if (selectedStoreId === store._id) startCreate();
      toast.success("Store archived.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to archive store.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[1fr_26rem]">
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        <button
          type="button"
          className={cn(
            "min-h-44 rounded-lg border border-dashed p-4 text-left transition-colors hover:border-primary/60",
            mode === "create" && "border-primary bg-primary/5",
          )}
          onClick={startCreate}
        >
          <StoreIcon className="size-7 text-muted-foreground" />
          <h2 className="mt-4 text-base font-semibold">Create store</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add another branch within the subscription limit.
          </p>
        </button>

        {stores.map((store) => (
          <div
            key={store._id}
            className={cn(
              "rounded-lg border bg-background p-4 transition-colors",
              selectedStoreId === store._id && mode === "edit" && "border-primary bg-primary/5",
            )}
          >
            <button type="button" className="w-full text-left" onClick={() => startEdit(store)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold">{store.name}</h2>
                  <p className="mt-1 truncate text-sm text-muted-foreground">/{store.slug}</p>
                </div>
                <Badge variant="secondary">{formatStatus(store.status)}</Badge>
              </div>
              <p className="mt-4 line-clamp-2 min-h-10 text-sm text-muted-foreground">
                {store.address ?? "No address set"}
              </p>
            </button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 gap-1.5"
              disabled={isSubmitting}
              onClick={() => void handleArchive(store)}
            >
              <ArchiveIcon className="size-4" />
              Archive
            </Button>
          </div>
        ))}
      </div>

      <aside className="rounded-lg border bg-background p-4">
        <div>
          <h2 className="text-lg font-semibold">
            {mode === "create" ? "New store" : "Edit store"}
          </h2>
          <p className="text-sm text-muted-foreground">
            These details appear in operational views and customer QR flows.
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <div className="grid gap-2">
            <Label htmlFor="store-name">Store name</Label>
            <Input
              id="store-name"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="Santos Cafe Makati"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="store-slug">Store slug</Label>
            <Input
              id="store-slug"
              value={form.slug}
              onChange={(event) => updateField("slug", event.target.value)}
              placeholder="santos-cafe-makati"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="store-address">Address</Label>
            <Input
              id="store-address"
              value={form.address}
              onChange={(event) => updateField("address", event.target.value)}
              placeholder="123 Salcedo Street, Makati City"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="store-contact">Contact number</Label>
            <Input
              id="store-contact"
              value={form.contactNumber}
              onChange={(event) => updateField("contactNumber", event.target.value)}
              placeholder="+63 2 8123 4567"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="store-logo">Logo URL</Label>
            <Input
              id="store-logo"
              value={form.logoUrl}
              onChange={(event) => updateField("logoUrl", event.target.value)}
              placeholder="https://example.com/logo.png"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="store-logo-alt">Logo alt text</Label>
            <Input
              id="store-logo-alt"
              value={form.logoAlt}
              onChange={(event) => updateField("logoAlt", event.target.value)}
              placeholder="Santos Cafe logo"
            />
          </div>

          <Button
            type="button"
            className="w-full gap-1.5"
            disabled={isSubmitting}
            onClick={handleSubmit}
          >
            <SaveIcon className="size-4" />
            {mode === "create" ? "Create store" : "Save changes"}
          </Button>
        </div>
      </aside>
    </section>
  );
}

function SignedOutState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold">Staff sign-in required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Store management is limited to active merchant staff.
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

function StoresSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-24 rounded-lg" />
      <div className="grid gap-4 xl:grid-cols-[1fr_26rem]">
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-44 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-[36rem] rounded-lg" />
      </div>
    </div>
  );
}

function storeToForm(store: Store): StoreFormState {
  return {
    name: store.name,
    slug: store.slug,
    address: store.address ?? "",
    contactNumber: store.contactNumber ?? "",
    logoUrl: store.logo?.url ?? "",
    logoAlt: store.logo?.alt ?? "",
  };
}

function logoValue(form: StoreFormState) {
  const url = optionalValue(form.logoUrl);
  const alt = optionalValue(form.logoAlt);
  return url || alt ? { url, alt } : undefined;
}

function optionalValue(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " ");
}
