import {
  ArrowRightIcon,
  ChefHatIcon,
  LayoutDashboardIcon,
  QrCodeIcon,
  ReceiptTextIcon,
  StoreIcon,
  UtensilsIcon,
} from "lucide-react";
import { Link } from "next-view-transitions";

import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";

const lifecycle = [
  {
    title: "Set up merchant",
    detail: "Create the restaurant workspace, first store, subscription defaults, and staff owner.",
    icon: StoreIcon,
  },
  {
    title: "Publish QR tables",
    detail: "Create tables, print QR codes, and let guests open the correct table menu.",
    icon: QrCodeIcon,
  },
  {
    title: "Run service",
    detail: "Kitchen, cashier, customer status, and dashboard screens update in realtime.",
    icon: ChefHatIcon,
  },
] as const;

const staffLinks = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboardIcon },
  { label: "Kitchen", href: "/kitchen", icon: ChefHatIcon },
  { label: "Cashier", href: "/cashier", icon: ReceiptTextIcon },
  { label: "Tables", href: "/tables", icon: QrCodeIcon },
] as const;

export default function Home() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-normal">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <UtensilsIcon className="size-4" />
            </span>
            Scan2Order
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
            <Link href="/order" className="hover:text-foreground">
              Customer QR
            </Link>
            <Link href="/kitchen" className="hover:text-foreground">
              Kitchen
            </Link>
            <Link href="/cashier" className="hover:text-foreground">
              Cashier
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/sign-in">Staff sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/sign-up">Create merchant</Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-10 md:px-6 lg:grid-cols-[1fr_26rem] lg:py-16">
        <div className="flex flex-col justify-center">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">Philippine restaurant QR ordering</Badge>
            <Badge variant="outline">Pay at cashier MVP</Badge>
          </div>
          <h1 className="mt-5 max-w-4xl text-4xl font-semibold tracking-normal md:text-6xl">
            From QR scan to kitchen ticket to paid table.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground md:text-lg">
            Scan2Order keeps the merchant setup, staff operations, and anonymous customer ordering
            lifecycle in one focused restaurant workflow.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/sign-up">
                Create merchant workspace
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/dashboard">Open operations</Link>
            </Button>
          </div>
        </div>

        <aside className="rounded-lg border bg-muted/25 p-4">
          <h2 className="text-base font-semibold tracking-normal">Staff workbench</h2>
          <div className="mt-4 grid gap-2">
            {staffLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Button key={item.href} asChild variant="outline" className="justify-start">
                  <Link href={item.href}>
                    <Icon className="size-4" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </div>
          <div className="mt-4 rounded-md border bg-background p-3">
            <p className="text-sm font-medium">Customer entry</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Guests enter through table QR codes using `/order?storeSlug=...&tableToken=...`.
            </p>
          </div>
        </aside>
      </section>

      <section className="border-t bg-muted/20">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-8 md:grid-cols-3 md:px-6">
          {lifecycle.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-lg border bg-background p-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-md bg-muted">
                    <Icon className="size-4" />
                  </span>
                  <h2 className="font-semibold tracking-normal">{item.title}</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.detail}</p>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
