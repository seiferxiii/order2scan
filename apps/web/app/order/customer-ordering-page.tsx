"use client";

import { useMutation, useQuery } from "convex/react";
import {
  CheckCircle2Icon,
  Clock3Icon,
  MinusIcon,
  PlusIcon,
  ReceiptTextIcon,
  ShoppingBagIcon,
  SparklesIcon,
  UtensilsIcon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@repo/backend/convex/_generated/api";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@repo/ui/components/ui/drawer";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cn } from "@repo/ui/lib/utils";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type Money = { amount: number; currency: "PHP" };
type ModifierGroup = Doc<"modifierGroups"> & { options: Doc<"modifierOptions">[] };
type PublicMenuItem = Doc<"menuItems"> & {
  variants: Doc<"variants">[];
  modifierGroups: ModifierGroup[];
};
type PublicCategory = Doc<"categories"> & { items: PublicMenuItem[] };
type CartItem = {
  id: string;
  menuItemId: Id<"menuItems">;
  name: string;
  basePrice: number;
  quantity: number;
  variantId?: Id<"variants">;
  variantName?: string;
  variantPriceDelta?: number;
  modifierOptionIds: Id<"modifierOptions">[];
  modifierNames: string[];
  modifierTotal: number;
  specialInstructions?: string;
};

const statusCopy: Record<string, string> = {
  submitted: "Sent to kitchen",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready for service",
  served: "Served",
  paid: "Paid",
  closed: "Closed",
  cancelled: "Cancelled",
};

export function CustomerOrderingPage() {
  const searchParams = useSearchParams();
  const storeSlug = searchParams.get("storeSlug")?.trim().toLowerCase() ?? "";
  const tableToken = searchParams.get("tableToken")?.trim() ?? "";
  const storageKey = `scan2order:${storeSlug}:${tableToken}:session`;
  const cartKey = `scan2order:${storeSlug}:${tableToken}:cart`;
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<PublicMenuItem | null>(null);
  const [isStarting, setIsStarting] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const startOrResume = useMutation(api.scan2order.sessions.startOrResume);
  const submitOrder = useMutation(api.scan2order.orders.submit);
  const hasQrParams = Boolean(storeSlug && tableToken);
  const resolvedQr = useQuery(
    api.scan2order.sessions.resolveQr,
    hasQrParams ? { storeSlug, tableToken } : "skip",
  );
  const menu = useQuery(api.scan2order.menu.publicMenu, hasQrParams ? { storeSlug } : "skip") as
    | PublicCategory[]
    | null
    | undefined;
  const orders = useQuery(
    api.scan2order.orders.listForSession,
    sessionToken ? { sessionToken } : "skip",
  );

  useEffect(() => {
    if (!hasQrParams) {
      setStartError("This QR code is missing table details.");
      setIsStarting(false);
      return;
    }

    const storedSessionToken = window.localStorage.getItem(storageKey);
    const storedCart = window.localStorage.getItem(cartKey);

    if (storedCart) {
      try {
        setCart(JSON.parse(storedCart) as CartItem[]);
      } catch {
        window.localStorage.removeItem(cartKey);
      }
    }

    void startOrResume({ storeSlug, tableToken, sessionToken: storedSessionToken ?? undefined })
      .then((session) => {
        window.localStorage.setItem(storageKey, session.sessionToken);
        setSessionToken(session.sessionToken);
        setStartError(null);
      })
      .catch((error: unknown) => {
        setStartError(error instanceof Error ? error.message : "This QR code is unavailable.");
      })
      .finally(() => setIsStarting(false));
  }, [cartKey, hasQrParams, startOrResume, storageKey, storeSlug, tableToken]);

  useEffect(() => {
    window.localStorage.setItem(cartKey, JSON.stringify(cart));
  }, [cart, cartKey]);

  useEffect(() => {
    if (!activeCategoryId && menu?.[0]) {
      setActiveCategoryId(menu[0]._id);
    }
  }, [activeCategoryId, menu]);

  const activeCategory = menu?.find((category) => category._id === activeCategoryId) ?? menu?.[0];
  const cartSubtotal = useMemo(
    () =>
      cart.reduce(
        (total, item) =>
          total +
          (item.basePrice + (item.variantPriceDelta ?? 0) + item.modifierTotal) * item.quantity,
        0,
      ),
    [cart],
  );
  const latestOrder = orders?.[0];

  async function handleSubmit() {
    if (!sessionToken || cart.length === 0) return;

    setIsSubmitting(true);
    try {
      const result = await submitOrder({
        sessionToken,
        items: cart.map((item) => ({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          variantId: item.variantId,
          modifierOptionIds: item.modifierOptionIds,
          specialInstructions: item.specialInstructions,
        })),
      });
      setCart([]);
      toast.success(`Order ${result.orderNumber} sent to the kitchen.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to submit order.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isStarting || (hasQrParams && (resolvedQr === undefined || menu === undefined))) {
    return (
      <PublicState
        icon={<Clock3Icon className="size-5" />}
        title="Opening your table"
        detail="Preparing your menu and table session."
      />
    );
  }

  if (startError || resolvedQr === null || menu === null) {
    return (
      <PublicState
        icon={<UtensilsIcon className="size-5" />}
        title="This QR code is not available"
        detail={startError ?? "Ask the cashier to scan or reprint this table QR code."}
      />
    );
  }

  if (!resolvedQr || !menu) {
    return (
      <PublicState
        icon={<UtensilsIcon className="size-5" />}
        title="This QR code is not available"
        detail="Open this page from the QR code on your table."
      />
    );
  }

  return (
    <main className="min-h-dvh bg-background pb-36 text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-muted-foreground">
              {resolvedQr.store.name}
            </p>
            <h1 className="truncate text-xl font-semibold tracking-normal">
              {resolvedQr.merchant.name}
            </h1>
          </div>
          <Badge variant="secondary" className="shrink-0 gap-1.5">
            <UtensilsIcon className="size-3.5" />
            {resolvedQr.table.name}
          </Badge>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 py-4">
        {latestOrder && (
          <div className="mb-4 rounded-lg border bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">Order {latestOrder.orderNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {statusCopy[latestOrder.status] ?? latestOrder.status}
                </p>
              </div>
              <Badge variant={latestOrder.status === "ready" ? "default" : "outline"}>
                {statusCopy[latestOrder.status] ?? latestOrder.status}
              </Badge>
            </div>
          </div>
        )}

        <div className="-mx-4 mb-4 no-scrollbar flex gap-2 overflow-x-auto px-4">
          {menu.map((category) => (
            <Button
              key={category._id}
              type="button"
              variant={activeCategory?._id === category._id ? "default" : "outline"}
              size="sm"
              className="shrink-0"
              onClick={() => setActiveCategoryId(category._id)}
            >
              {category.name}
            </Button>
          ))}
        </div>

        <div className="space-y-3">
          {activeCategory?.items.length === 0 && (
            <EmptyMenu title="No items in this category" detail="Please choose another category." />
          )}
          {activeCategory?.items.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => setSelectedItem(item)}
              className="grid w-full grid-cols-[1fr_auto] gap-3 rounded-lg border bg-card p-3 text-left shadow-xs transition hover:border-foreground/20"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-base font-semibold tracking-normal">{item.name}</h2>
                  {item.preparationTimeMinutes && (
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {item.preparationTimeMinutes}m
                    </Badge>
                  )}
                </div>
                {item.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {item.description}
                  </p>
                )}
                <p className="mt-2 text-sm font-semibold">{formatMoney(item.price)}</p>
              </div>
              {item.image?.url ? (
                <img
                  src={item.image.url}
                  alt={item.image.alt ?? item.name}
                  className="size-20 rounded-md object-cover"
                />
              ) : (
                <div className="flex size-20 items-center justify-center rounded-md bg-muted">
                  <SparklesIcon className="size-5 text-muted-foreground" />
                </div>
              )}
            </button>
          ))}
        </div>
      </section>

      <CartBar
        cart={cart}
        subtotal={cartSubtotal}
        isSubmitting={isSubmitting}
        onQuantityChange={setCartQuantity}
        onSubmit={handleSubmit}
      />
      <ItemDrawer
        item={selectedItem}
        onOpenChange={(open) => !open && setSelectedItem(null)}
        onAdd={addCartItem}
      />
    </main>
  );

  function addCartItem(item: CartItem) {
    setCart((current) => [...current, item]);
    setSelectedItem(null);
    toast.success(`${item.name} added to cart.`);
  }

  function setCartQuantity(itemId: string, quantity: number) {
    setCart((current) =>
      quantity < 1
        ? current.filter((item) => item.id !== itemId)
        : current.map((item) => (item.id === itemId ? { ...item, quantity } : item)),
    );
  }
}

function ItemDrawer({
  item,
  onOpenChange,
  onAdd,
}: {
  item: PublicMenuItem | null;
  onOpenChange: (open: boolean) => void;
  onAdd: (item: CartItem) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [variantId, setVariantId] = useState<Id<"variants"> | undefined>();
  const [selectedOptions, setSelectedOptions] = useState<Id<"modifierOptions">[]>([]);
  const [specialInstructions, setSpecialInstructions] = useState("");

  useEffect(() => {
    setQuantity(1);
    setVariantId(undefined);
    setSelectedOptions([]);
    setSpecialInstructions("");
  }, [item?._id]);

  const selectedVariant = item?.variants.find((variant) => variant._id === variantId);
  const selectedModifierOptions =
    item?.modifierGroups.flatMap((group) =>
      group.options.filter((option) => selectedOptions.includes(option._id)),
    ) ?? [];
  const unitTotal =
    (item?.price.amount ?? 0) +
    (selectedVariant?.priceDelta.amount ?? 0) +
    selectedModifierOptions.reduce((total, option) => total + option.priceDelta.amount, 0);

  function toggleOption(group: ModifierGroup, option: Doc<"modifierOptions">) {
    setSelectedOptions((current) => {
      const isSelected = current.includes(option._id);
      const withoutGroup = current.filter(
        (optionId) => !group.options.some((groupOption) => groupOption._id === optionId),
      );
      if (isSelected) return current.filter((optionId) => optionId !== option._id);
      if (group.selectionRule.maxSelections === 1) return [...withoutGroup, option._id];
      return [...current, option._id];
    });
  }

  function isValidSelection() {
    if (!item) return false;
    return item.modifierGroups.every((group) => {
      const count = selectedOptions.filter((optionId) =>
        group.options.some((option) => option._id === optionId),
      ).length;
      return (
        count >= group.selectionRule.minSelections && count <= group.selectionRule.maxSelections
      );
    });
  }

  if (!item) {
    return <Drawer open={false} onOpenChange={onOpenChange} />;
  }

  return (
    <Drawer open={Boolean(item)} onOpenChange={onOpenChange}>
      <DrawerContent>
        <div className="mx-auto flex max-h-[78dvh] w-full max-w-2xl flex-col">
          <DrawerHeader className="text-left">
            {item.image?.url && (
              <img
                src={item.image.url}
                alt={item.image.alt ?? item.name}
                className="mb-3 h-44 w-full rounded-lg object-cover"
              />
            )}
            <DrawerTitle className="text-xl">{item.name}</DrawerTitle>
            <p className="text-sm text-muted-foreground">{item.description}</p>
          </DrawerHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
            {item.variants.length > 0 && (
              <OptionSection title="Choose one">
                {item.variants.map((variant) => (
                  <OptionButton
                    key={variant._id}
                    selected={variantId === variant._id}
                    label={variant.name}
                    priceDelta={variant.priceDelta.amount}
                    onClick={() => setVariantId(variant._id)}
                  />
                ))}
              </OptionSection>
            )}

            {item.modifierGroups.map((group) => (
              <OptionSection
                key={group._id}
                title={group.name}
                detail={`${group.selectionRule.minSelections}-${group.selectionRule.maxSelections} selections`}
              >
                {group.options.map((option) => (
                  <OptionButton
                    key={option._id}
                    selected={selectedOptions.includes(option._id)}
                    label={option.name}
                    priceDelta={option.priceDelta.amount}
                    onClick={() => toggleOption(group, option)}
                  />
                ))}
              </OptionSection>
            ))}

            <div className="space-y-2">
              <p className="text-sm font-medium">Special instructions</p>
              <Textarea
                value={specialInstructions}
                onChange={(event) => setSpecialInstructions(event.target.value)}
                placeholder="No onions, sauce on the side..."
                maxLength={240}
              />
            </div>
          </div>

          <DrawerFooter className="border-t bg-background">
            <div className="flex items-center justify-between">
              <Stepper value={quantity} onChange={setQuantity} />
              <Button
                type="button"
                disabled={!isValidSelection()}
                onClick={() =>
                  onAdd({
                    id: crypto.randomUUID(),
                    menuItemId: item._id,
                    name: item.name,
                    basePrice: item.price.amount,
                    quantity,
                    variantId,
                    variantName: selectedVariant?.name,
                    variantPriceDelta: selectedVariant?.priceDelta.amount,
                    modifierOptionIds: selectedOptions,
                    modifierNames: selectedModifierOptions.map((option) => option.name),
                    modifierTotal: selectedModifierOptions.reduce(
                      (total, option) => total + option.priceDelta.amount,
                      0,
                    ),
                    specialInstructions: specialInstructions.trim() || undefined,
                  })
                }
              >
                Add {formatMoney({ amount: unitTotal * quantity, currency: "PHP" })}
              </Button>
            </div>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function CartBar({
  cart,
  subtotal,
  isSubmitting,
  onQuantityChange,
  onSubmit,
}: {
  cart: CartItem[];
  subtotal: number;
  isSubmitting: boolean;
  onQuantityChange: (id: string, quantity: number) => void;
  onSubmit: () => void;
}) {
  if (cart.length === 0) return null;

  return (
    <aside className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 shadow-lg backdrop-blur">
      <div className="mx-auto max-w-5xl space-y-3">
        <details className="rounded-lg border bg-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3">
            <span className="flex items-center gap-2 text-sm font-medium">
              <ShoppingBagIcon className="size-4" />
              {cart.reduce((total, item) => total + item.quantity, 0)} item(s)
            </span>
            <span className="text-sm font-semibold">
              {formatMoney({ amount: subtotal, currency: "PHP" })}
            </span>
          </summary>
          <div className="max-h-52 space-y-2 overflow-y-auto border-t p-3">
            {cart.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[item.variantName, ...item.modifierNames].filter(Boolean).join(", ") ||
                      "Regular"}
                  </p>
                </div>
                <Stepper
                  value={item.quantity}
                  onChange={(quantity) => onQuantityChange(item.id, quantity)}
                />
              </div>
            ))}
          </div>
        </details>
        <Button type="button" className="h-11 w-full" onClick={onSubmit} disabled={isSubmitting}>
          <ReceiptTextIcon className="size-4" />
          {isSubmitting ? "Sending order..." : "Submit order - Pay at cashier"}
        </Button>
      </div>
    </aside>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="flex h-9 items-center rounded-md border">
      <Button type="button" variant="ghost" size="icon-sm" onClick={() => onChange(value - 1)}>
        <MinusIcon className="size-4" />
        <span className="sr-only">Decrease quantity</span>
      </Button>
      <span className="w-8 text-center text-sm font-medium">{value}</span>
      <Button type="button" variant="ghost" size="icon-sm" onClick={() => onChange(value + 1)}>
        <PlusIcon className="size-4" />
        <span className="sr-only">Increase quantity</span>
      </Button>
    </div>
  );
}

function OptionSection({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{title}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function OptionButton({
  selected,
  label,
  priceDelta,
  onClick,
}: {
  selected: boolean;
  label: string;
  priceDelta: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm",
        selected && "border-foreground bg-muted",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <CheckCircle2Icon
          className={cn("size-4 shrink-0", selected ? "opacity-100" : "opacity-20")}
        />
        <span className="truncate">{label}</span>
      </span>
      {priceDelta > 0 && (
        <span className="text-xs text-muted-foreground">
          +{formatMoney({ amount: priceDelta, currency: "PHP" })}
        </span>
      )}
    </button>
  );
}

function EmptyMenu({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-lg border border-dashed p-6 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

function PublicState({
  icon,
  title,
  detail,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-center">
      <div className="max-w-sm space-y-3">
        <div className="mx-auto flex size-11 items-center justify-center rounded-lg bg-muted">
          {icon}
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-normal">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          Restaurant staff can reprint QR codes from Tables.
        </p>
      </div>
    </main>
  );
}

function formatMoney(money: Money) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: money.currency,
    maximumFractionDigits: 2,
  }).format(money.amount / 100);
}
