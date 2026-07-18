"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  ArchiveIcon,
  Building2Icon,
  EditIcon,
  ImageIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  SaveIcon,
  StoreIcon,
  UploadIcon,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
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
  logoStorageId?: Id<"_storage">;
  logoPreviewUrl: string;
  logoAlt: string;
};

const emptyStoreForm: StoreFormState = {
  name: "",
  slug: "",
  address: "",
  contactNumber: "",
  logoPreviewUrl: "",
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
  const generateLogoUploadUrl = useMutation(api.scan2order.stores.generateLogoUploadUrl);
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [selectedStoreId, setSelectedStoreId] = useState<Id<"stores"> | null>(null);
  const [form, setForm] = useState<StoreFormState>(emptyStoreForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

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
    setIsEditorOpen(true);
  }

  function startEdit(store: Store) {
    setMode("edit");
    setSelectedStoreId(store._id);
    setForm(storeToForm(store));
    setIsEditorOpen(true);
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
      setIsEditorOpen(false);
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

  async function handleLogoFile(file: File | undefined) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }

    setIsUploadingLogo(true);
    try {
      const uploadUrl = await generateLogoUploadUrl({ merchantId: access.merchantId });
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!response.ok) {
        throw new Error("Logo upload failed.");
      }

      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      const previewUrl = window.URL.createObjectURL(file);

      setForm((current) => ({
        ...current,
        logoStorageId: storageId,
        logoPreviewUrl: previewUrl,
        logoAlt: current.logoAlt || file.name.replace(/\.[^.]+$/, ""),
      }));
      toast.success("Logo uploaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to upload logo.");
    } finally {
      setIsUploadingLogo(false);
    }
  }

  return (
    <>
      <section className="rounded-lg border bg-background">
        <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-normal">Active branches</h2>
            <p className="text-sm text-muted-foreground">
              Store details used by QR menus, cashier, kitchen, and reports.
            </p>
          </div>
          <Button type="button" className="gap-1.5 md:self-start" onClick={startCreate}>
            <PlusIcon className="size-4" />
            New branch
          </Button>
        </div>

        {stores.length === 0 ? (
          <button
            type="button"
            onClick={startCreate}
            className="flex min-h-72 w-full items-center justify-center border-dashed p-8 text-center"
          >
            <span className="max-w-sm">
              <span className="mx-auto flex size-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <StoreIcon className="size-5" />
              </span>
              <span className="mt-3 block font-semibold">Create your first branch</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Branches are where tables, menus, cashier activity, and kitchen queues attach.
              </span>
            </span>
          </button>
        ) : (
          <div className="divide-y">
            {stores.map((store) => (
              <StoreRow
                key={store._id}
                store={store}
                isSelected={selectedStoreId === store._id && mode === "edit"}
                isSubmitting={isSubmitting}
                onEdit={() => startEdit(store)}
                onArchive={() => void handleArchive(store)}
              />
            ))}
          </div>
        )}
      </section>

      <Dialog open={isEditorOpen} onOpenChange={setIsEditorOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{mode === "create" ? "New branch" : "Edit branch"}</DialogTitle>
            <DialogDescription>
              These details appear in operational views and customer QR flows.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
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
              <Label htmlFor="store-logo">Store logo</Label>
              <div className="overflow-hidden rounded-md border">
                {form.logoPreviewUrl ? (
                  <img
                    src={form.logoPreviewUrl}
                    alt={form.logoAlt || form.name}
                    className="h-36 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-muted">
                    <ImageIcon className="size-8 text-muted-foreground" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 border-t p-3">
                  <Input
                    id="store-logo"
                    type="file"
                    accept="image/*"
                    onChange={(event) => void handleLogoFile(event.target.files?.[0])}
                    disabled={isUploadingLogo}
                    className="min-w-0"
                  />
                  <UploadIcon className="size-4 shrink-0 text-muted-foreground" />
                </div>
              </div>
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
        </DialogContent>
      </Dialog>
    </>
  );
}

function StoreRow({
  store,
  isSelected,
  isSubmitting,
  onEdit,
  onArchive,
}: {
  store: Store;
  isSelected: boolean;
  isSubmitting: boolean;
  onEdit: () => void;
  onArchive: () => void;
}) {
  return (
    <div
      className={cn(
        "grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto]",
        isSelected && "bg-primary/5",
      )}
    >
      <button type="button" className="min-w-0 text-left" onClick={onEdit}>
        <div className="flex min-w-0 items-start gap-3">
          {store.logo?.url ? (
            <img
              src={store.logo.url}
              alt={store.logo.alt ?? store.name}
              className="size-14 shrink-0 rounded-md border object-cover"
            />
          ) : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
              <StoreIcon className="size-5" />
            </span>
          )}
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate text-base font-semibold">{store.name}</span>
              <Badge variant="secondary">{formatStatus(store.status)}</Badge>
            </span>
            <span className="mt-1 block truncate text-sm text-muted-foreground">/{store.slug}</span>
            <span className="mt-3 grid gap-1 text-sm text-muted-foreground md:grid-cols-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPinIcon className="size-3.5 shrink-0" />
                <span className="truncate">{store.address ?? "No address set"}</span>
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                <PhoneIcon className="size-3.5 shrink-0" />
                <span className="truncate">{store.contactNumber ?? "No contact set"}</span>
              </span>
            </span>
          </span>
        </div>
      </button>

      <div className="flex items-center gap-2 lg:justify-end">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={onEdit}>
          <EditIcon className="size-4" />
          Edit
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={isSubmitting}
          onClick={onArchive}
        >
          <ArchiveIcon className="size-4" />
          Archive
        </Button>
      </div>
    </div>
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
    logoStorageId: store.logo?.storageId,
    logoPreviewUrl: store.logo?.url ?? "",
    logoAlt: store.logo?.alt ?? "",
  };
}

function logoValue(form: StoreFormState) {
  const alt = optionalValue(form.logoAlt);
  return form.logoStorageId || alt ? { storageId: form.logoStorageId, alt } : undefined;
}

function optionalValue(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " ");
}
