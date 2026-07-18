"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { EyeOffIcon, ImageIcon, PlusIcon, SaveIcon, UploadIcon, UtensilsIcon } from "lucide-react";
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
import type React from "react";

type Store = Doc<"stores">;
type Availability = "available" | "sold_out" | "hidden";
type MenuItem = Doc<"menuItems"> & {
  variants: Doc<"variants">[];
  modifierGroups: Array<Doc<"modifierGroups"> & { options: Doc<"modifierOptions">[] }>;
};
type Category = Doc<"categories"> & { items: MenuItem[] };

type ItemForm = {
  name: string;
  description: string;
  price: string;
  imageStorageId?: Id<"_storage">;
  imagePreviewUrl: string;
  imageAlt: string;
  sku: string;
  preparationTimeMinutes: string;
  availability: Availability;
};

const emptyItemForm: ItemForm = {
  name: "",
  description: "",
  price: "",
  imagePreviewUrl: "",
  imageAlt: "",
  sku: "",
  preparationTimeMinutes: "",
  availability: "available",
};

export default function MenuPage() {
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
  const [selectedStoreId, setSelectedStoreId] = useState<Id<"stores"> | null>(null);

  useEffect(() => {
    if (!selectedStoreId && stores?.[0]) {
      setSelectedStoreId(stores[0]._id);
    }
  }, [selectedStoreId, stores]);

  const menu = useQuery(
    api.scan2order.menu.listForManagement,
    selectedStoreId ? { storeId: selectedStoreId } : "skip",
  ) as Category[] | undefined;
  const selectedStore = stores?.find((store) => store._id === selectedStoreId) ?? null;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <MenuSkeleton />}
          {!isLoading && !isAuthenticated && (
            <EmptyState title="Sign in required" detail="Menu management is private." />
          )}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No menu access"
              detail="Ask an owner to add your staff account to a merchant."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <UtensilsIcon className="size-3.5" />
                      Menu
                    </Badge>
                    <Badge variant="secondary">
                      {menu?.reduce((count, category) => count + category.items.length, 0) ?? 0}{" "}
                      items
                    </Badge>
                  </div>
                  <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
                    Menu builder
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Maintain categories, prices, photos, and live availability for customer QR
                    menus.
                  </p>
                </div>
                <select
                  value={selectedStoreId ?? ""}
                  onChange={(event) => setSelectedStoreId(event.target.value as Id<"stores">)}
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

              {!stores || !menu ? (
                <MenuSkeleton />
              ) : stores.length === 0 || !selectedStore ? (
                <EmptyState
                  title="No active stores"
                  detail="Create a store before adding menu items."
                />
              ) : (
                <MenuWorkspace store={selectedStore} menu={menu} />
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
              <BreadcrumbPage>Menu builder</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function MenuWorkspace({ store, menu }: { store: Store; menu: Category[] }) {
  const createCategory = useMutation(api.scan2order.menu.createCategory);
  const updateCategory = useMutation(api.scan2order.menu.updateCategory);
  const createMenuItem = useMutation(api.scan2order.menu.createMenuItem);
  const updateMenuItem = useMutation(api.scan2order.menu.updateMenuItem);
  const generateImageUploadUrl = useMutation(api.scan2order.menu.generateImageUploadUrl);
  const [categoryName, setCategoryName] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<Id<"categories"> | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<Id<"menuItems"> | null>(null);
  const [form, setForm] = useState<ItemForm>(emptyItemForm);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const selectedCategory = useMemo(
    () => menu.find((category) => category._id === selectedCategoryId) ?? menu[0] ?? null,
    [menu, selectedCategoryId],
  );
  const selectedItem = selectedCategory?.items.find((item) => item._id === selectedItemId) ?? null;

  useEffect(() => {
    if (!selectedCategoryId && menu[0]) {
      setSelectedCategoryId(menu[0]._id);
    }
  }, [menu, selectedCategoryId]);

  useEffect(() => {
    if (selectedItem) {
      setForm(itemToForm(selectedItem));
    }
  }, [selectedItem]);

  async function handleCreateCategory() {
    const name = categoryName.trim();
    if (!name) {
      toast.error("Category name is required.");
      return;
    }

    setBusyId("category");
    try {
      const categoryId = await createCategory({ storeId: store._id, name });
      setCategoryName("");
      setSelectedCategoryId(categoryId);
      toast.success("Category created.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create category.");
    } finally {
      setBusyId(null);
    }
  }

  async function updateCategoryAvailability(category: Category, availability: Availability) {
    setBusyId(category._id);
    try {
      await updateCategory({ categoryId: category._id, availability });
      toast.success("Category availability updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update category.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveItem() {
    if (!selectedCategory) {
      toast.error("Create a category first.");
      return;
    }
    if (!form.name.trim() || Number(form.price) < 0 || !Number.isFinite(Number(form.price))) {
      toast.error("Item name and a valid price are required.");
      return;
    }

    const payload = {
      categoryId: selectedCategory._id,
      name: form.name,
      description: optionalValue(form.description),
      price: { amount: Math.round(Number(form.price) * 100) / 100, currency: "PHP" as const },
      image: imageValue(form),
      sku: optionalValue(form.sku),
      preparationTimeMinutes: optionalNumber(form.preparationTimeMinutes),
      availability: form.availability,
    };

    setBusyId("item");
    try {
      if (selectedItem) {
        await updateMenuItem({ menuItemId: selectedItem._id, ...payload });
        toast.success("Menu item updated.");
      } else {
        const itemId = await createMenuItem(payload);
        setSelectedItemId(itemId);
        toast.success("Menu item created.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save menu item.");
    } finally {
      setBusyId(null);
    }
  }

  function startNewItem(categoryId: Id<"categories">) {
    setSelectedCategoryId(categoryId);
    setSelectedItemId(null);
    setForm(emptyItemForm);
  }

  async function handleImageFile(file: File | undefined) {
    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }

    setIsUploadingImage(true);
    try {
      const uploadUrl = await generateImageUploadUrl({ storeId: store._id });
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!response.ok) {
        throw new Error("Image upload failed.");
      }

      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      const previewUrl = window.URL.createObjectURL(file);

      setForm((current) => ({
        ...current,
        imageStorageId: storageId,
        imagePreviewUrl: previewUrl,
        imageAlt: current.imageAlt || file.name.replace(/\.[^.]+$/, ""),
      }));
      toast.success("Image uploaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to upload image.");
    } finally {
      setIsUploadingImage(false);
    }
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[18rem_1fr_25rem]">
      <aside className="rounded-lg border p-4">
        <h2 className="text-base font-semibold tracking-normal">Categories</h2>
        <div className="mt-4 flex gap-2">
          <Input
            value={categoryName}
            onChange={(event) => setCategoryName(event.target.value)}
            placeholder="Mains"
          />
          <Button
            size="icon"
            onClick={handleCreateCategory}
            disabled={busyId === "category"}
            aria-label="Add category"
          >
            <PlusIcon className="size-4" />
          </Button>
        </div>
        <div className="mt-4 grid gap-2">
          {menu.map((category) => (
            <button
              key={category._id}
              type="button"
              onClick={() => setSelectedCategoryId(category._id)}
              className={cn(
                "rounded-md border px-3 py-2 text-left text-sm",
                selectedCategory?._id === category._id && "border-primary bg-muted",
              )}
            >
              <span className="block font-medium">{category.name}</span>
              <span className="text-xs text-muted-foreground">
                {category.items.length} items · {category.availability}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <div className="rounded-lg border">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold tracking-normal">
              {selectedCategory?.name ?? "No category"}
            </h2>
            <p className="text-sm text-muted-foreground">
              Items visible to kitchen and customer flows
            </p>
          </div>
          {selectedCategory && (
            <div className="flex gap-2">
              <AvailabilitySelect
                value={selectedCategory.availability}
                onChange={(availability) =>
                  updateCategoryAvailability(selectedCategory, availability)
                }
                disabled={busyId === selectedCategory._id}
              />
              <Button variant="outline" onClick={() => startNewItem(selectedCategory._id)}>
                <PlusIcon className="size-4" />
                New item
              </Button>
            </div>
          )}
        </div>
        <div className="divide-y">
          {selectedCategory?.items.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => setSelectedItemId(item._id)}
              className={cn(
                "grid w-full gap-3 px-4 py-3 text-left md:grid-cols-[1fr_auto]",
                selectedItemId === item._id && "bg-muted/60",
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{item.name}</span>
                  <Badge variant={item.availability === "available" ? "secondary" : "outline"}>
                    {item.availability}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                  {item.description || "No description"}
                </p>
              </div>
              <span className="text-sm font-medium">{formatMoney(item.price.amount)}</span>
            </button>
          ))}
          {!selectedCategory?.items.length && (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Add the first item in this category.
            </div>
          )}
        </div>
      </div>

      <aside className="rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <EyeOffIcon className="size-4" />
          <h2 className="text-base font-semibold tracking-normal">
            {selectedItem ? "Edit item" : "New item"}
          </h2>
        </div>
        <div className="mt-4 grid gap-3">
          <Field label="Name">
            <Input
              value={form.name}
              onChange={(event) => setFormValue(setForm, "name", event.target.value)}
            />
          </Field>
          <Field label="Description">
            <Textarea
              value={form.description}
              onChange={(event) => setFormValue(setForm, "description", event.target.value)}
              className="min-h-20"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price">
              <Input
                inputMode="decimal"
                value={form.price}
                onChange={(event) => setFormValue(setForm, "price", event.target.value)}
              />
            </Field>
            <Field label="Prep min">
              <Input
                inputMode="numeric"
                value={form.preparationTimeMinutes}
                onChange={(event) =>
                  setFormValue(setForm, "preparationTimeMinutes", event.target.value)
                }
              />
            </Field>
          </div>
          <Field label="Availability">
            <AvailabilitySelect
              value={form.availability}
              onChange={(availability) => setFormValue(setForm, "availability", availability)}
            />
          </Field>
          <div className="grid gap-2">
            <Label htmlFor="menu-image">Image</Label>
            <div className="overflow-hidden rounded-md border">
              {form.imagePreviewUrl ? (
                <img
                  src={form.imagePreviewUrl}
                  alt={form.imageAlt || form.name}
                  className="h-36 w-full object-cover"
                />
              ) : (
                <div className="flex h-36 items-center justify-center bg-muted">
                  <ImageIcon className="size-8 text-muted-foreground" />
                </div>
              )}
              <div className="flex items-center justify-between gap-3 border-t p-3">
                <Input
                  id="menu-image"
                  type="file"
                  accept="image/*"
                  onChange={(event) => void handleImageFile(event.target.files?.[0])}
                  disabled={isUploadingImage}
                  className="min-w-0"
                />
                <UploadIcon className="size-4 shrink-0 text-muted-foreground" />
              </div>
            </div>
          </div>
          <Field label="Image alt">
            <Input
              value={form.imageAlt}
              onChange={(event) => setFormValue(setForm, "imageAlt", event.target.value)}
            />
          </Field>
          <Field label="SKU">
            <Input
              value={form.sku}
              onChange={(event) => setFormValue(setForm, "sku", event.target.value)}
            />
          </Field>
          <Button onClick={handleSaveItem} disabled={busyId === "item"}>
            <SaveIcon className="size-4" />
            Save item
          </Button>
        </div>
      </aside>
    </section>
  );
}

function AvailabilitySelect({
  value,
  onChange,
  disabled,
}: {
  value: Availability;
  onChange: (value: Availability) => void;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as Availability)}
      className="h-9 rounded-md border bg-background px-3 text-sm"
      disabled={disabled}
    >
      <option value="available">Available</option>
      <option value="sold_out">Sold out</option>
      <option value="hidden">Hidden</option>
    </select>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function MenuSkeleton() {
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

function setFormValue<T extends keyof ItemForm>(
  setForm: React.Dispatch<React.SetStateAction<ItemForm>>,
  key: T,
  value: ItemForm[T],
) {
  setForm((current) => ({ ...current, [key]: value }));
}

function itemToForm(item: MenuItem): ItemForm {
  return {
    name: item.name,
    description: item.description ?? "",
    price: item.price.amount.toString(),
    imageStorageId: item.image?.storageId,
    imagePreviewUrl: item.image?.url ?? "",
    imageAlt: item.image?.alt ?? "",
    sku: item.sku ?? "",
    preparationTimeMinutes: item.preparationTimeMinutes?.toString() ?? "",
    availability: item.availability,
  };
}

function imageValue(form: ItemForm) {
  if (!form.imageStorageId && !form.imageAlt.trim()) return undefined;
  return {
    storageId: form.imageStorageId,
    alt: optionalValue(form.imageAlt),
  };
}

function optionalValue(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function optionalNumber(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
  }).format(amount);
}
