"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { ImageIcon, PlusIcon, SaveIcon, UploadIcon, UtensilsIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AppSidebar } from "@/features/dashboard/components/app-sidebar";
import { api } from "@repo/backend/convex/_generated/api";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/components/ui/accordion";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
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
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);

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
      setIsItemDialogOpen(false);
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
    setIsItemDialogOpen(true);
  }

  function startEditItem(categoryId: Id<"categories">, itemId: Id<"menuItems">) {
    setSelectedCategoryId(categoryId);
    setSelectedItemId(itemId);
    setIsItemDialogOpen(true);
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
    <>
      <Tabs defaultValue="items" className="space-y-4">
        <TabsList>
          <TabsTrigger value="items">Items</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border bg-background p-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-normal">Menu items</h2>
              <p className="text-sm text-muted-foreground">
                Edit photos, prices, status, and prep metadata by category.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <AvailabilitySelect
                value={selectedCategory?.availability ?? "available"}
                onChange={(availability) =>
                  selectedCategory && updateCategoryAvailability(selectedCategory, availability)
                }
                disabled={!selectedCategory || busyId === selectedCategory._id}
              />
              <Button
                type="button"
                disabled={!selectedCategory}
                onClick={() => selectedCategory && startNewItem(selectedCategory._id)}
              >
                <PlusIcon className="size-4" />
                New item
              </Button>
            </div>
          </div>

          <Accordion
            type="single"
            collapsible
            value={selectedCategoryId ?? undefined}
            onValueChange={(value) => value && setSelectedCategoryId(value as Id<"categories">)}
            className="rounded-lg border bg-background"
          >
            {menu.map((category) => (
              <AccordionItem key={category._id} value={category._id}>
                <AccordionTrigger className="px-4 hover:no-underline">
                  <span className="flex min-w-0 flex-wrap items-center gap-2 text-left">
                    <span className="font-semibold">{category.name}</span>
                    <Badge variant="secondary">{category.items.length} items</Badge>
                    <Badge
                      variant={category.availability === "available" ? "outline" : "secondary"}
                    >
                      {category.availability}
                    </Badge>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4">
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {category.items.map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => startEditItem(category._id, item._id)}
                        className={cn(
                          "grid min-h-28 gap-3 rounded-md border bg-background p-3 text-left transition-colors hover:border-primary/60",
                          selectedItemId === item._id && "border-primary bg-primary/5",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          {item.image?.url ? (
                            <img
                              src={item.image.url}
                              alt={item.image.alt ?? item.name}
                              className="size-16 shrink-0 rounded-md object-cover"
                            />
                          ) : (
                            <span className="flex size-16 shrink-0 items-center justify-center rounded-md bg-muted">
                              <ImageIcon className="size-6 text-muted-foreground" />
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{item.name}</span>
                            <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                              {item.description || "No description"}
                            </span>
                          </span>
                        </div>
                        <span className="flex items-center justify-between gap-3 text-sm">
                          <Badge
                            variant={item.availability === "available" ? "secondary" : "outline"}
                          >
                            {item.availability}
                          </Badge>
                          <span className="font-semibold">{formatMoney(item.price.amount)}</span>
                        </span>
                      </button>
                    ))}
                    {category.items.length === 0 && (
                      <button
                        type="button"
                        onClick={() => startNewItem(category._id)}
                        className="flex min-h-28 items-center justify-center rounded-md border border-dashed p-4 text-sm text-muted-foreground"
                      >
                        Add the first item
                      </button>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </TabsContent>

        <TabsContent value="categories">
          <div className="rounded-lg border bg-background p-4">
            <h2 className="text-base font-semibold tracking-normal">Categories</h2>
            <div className="mt-4 flex max-w-lg gap-2">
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
            <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {menu.map((category) => (
                <div key={category._id} className="rounded-md border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{category.name}</p>
                      <p className="text-sm text-muted-foreground">{category.items.length} items</p>
                    </div>
                    <AvailabilitySelect
                      value={category.availability}
                      onChange={(availability) =>
                        updateCategoryAvailability(category, availability)
                      }
                      disabled={busyId === category._id}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedItem ? "Edit item" : "New item"}</DialogTitle>
            <DialogDescription>
              Set the details customers see and kitchen staff rely on.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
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
        </DialogContent>
      </Dialog>
    </>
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
