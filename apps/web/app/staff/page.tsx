"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { CopyIcon, ShieldCheckIcon, UserMinusIcon, UserPlusIcon, UsersIcon } from "lucide-react";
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
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

import type { Doc, Id } from "@repo/backend/convex/_generated/dataModel";

type StaffMember = Doc<"staff">;
type Store = Doc<"stores">;
type StaffRole = "manager" | "cashier" | "kitchen";

const roles: { value: StaffRole; label: string }[] = [
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
  { value: "kitchen", label: "Kitchen" },
];

export default function StaffPage() {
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
  const staff = useQuery(
    api.scan2order.staff.list,
    selectedAccess ? { merchantId: selectedAccess.merchantId, includeDisabled: true } : "skip",
  ) as StaffMember[] | undefined;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageHeader />
        <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
          {isLoading && <StaffSkeleton />}
          {!isLoading && !isAuthenticated && (
            <EmptyState title="Sign in required" detail="Staff management is private." />
          )}
          {isAuthenticated && access && access.length === 0 && (
            <EmptyState
              title="No staff access"
              detail="Ask an owner to add your account to a merchant."
            />
          )}
          {isAuthenticated && selectedAccess && (
            <>
              <section className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <UsersIcon className="size-3.5" />
                      Team
                    </Badge>
                    <Badge variant="secondary">{staff?.length ?? 0} staff records</Badge>
                  </div>
                  <h1 className="mt-2 text-2xl font-semibold tracking-normal md:text-3xl">
                    Staff management
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Invite staff, assign roles, and keep store access aligned with operations.
                  </p>
                </div>
              </section>

              {!stores || !staff ? (
                <StaffSkeleton />
              ) : (
                <StaffWorkspace access={selectedAccess} stores={stores} staff={staff} />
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
              <BreadcrumbPage>Staff management</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}

function StaffWorkspace({
  access,
  stores,
  staff,
}: {
  access: StaffMember;
  stores: Store[];
  staff: StaffMember[];
}) {
  const inviteStaff = useMutation(api.scan2order.staff.invite);
  const updateStaff = useMutation(api.scan2order.staff.update);
  const disableStaff = useMutation(api.scan2order.staff.disable);
  const defaultStoreIds = useMemo(() => stores.map((store) => store._id), [stores]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>("cashier");
  const [storeIds, setStoreIds] = useState<Id<"stores">[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [latestInviteLink, setLatestInviteLink] = useState<string | null>(null);

  useEffect(() => {
    if (storeIds.length === 0 && defaultStoreIds[0]) {
      setStoreIds([defaultStoreIds[0]]);
    }
  }, [defaultStoreIds, storeIds.length]);

  async function handleInvite() {
    if (!email.trim()) {
      toast.error("Email is required.");
      return;
    }

    setBusyId("invite");
    try {
      const invite = await inviteStaff({
        merchantId: access.merchantId,
        email,
        name: optionalValue(name),
        role,
        storeIds,
      });
      const inviteLink = `${window.location.origin}/accept-invite?token=${invite.inviteToken}`;
      setEmail("");
      setName("");
      setRole("cashier");
      setStoreIds(defaultStoreIds[0] ? [defaultStoreIds[0]] : []);
      setLatestInviteLink(inviteLink);
      await copyText(inviteLink);
      toast.success("Staff invitation link copied.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to invite staff.");
    } finally {
      setBusyId(null);
    }
  }

  async function updateRole(member: StaffMember, nextRole: StaffRole) {
    setBusyId(member._id);
    try {
      await updateStaff({ staffId: member._id, role: nextRole });
      toast.success("Role updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update role.");
    } finally {
      setBusyId(null);
    }
  }

  async function updateStatus(member: StaffMember, status: "invited" | "active" | "disabled") {
    setBusyId(member._id);
    try {
      await updateStaff({ staffId: member._id, status });
      toast.success("Staff status updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDisable(member: StaffMember) {
    setBusyId(member._id);
    try {
      await disableStaff({ staffId: member._id });
      toast.success("Staff access disabled.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to disable staff.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[1fr_24rem]">
      <div className="overflow-hidden rounded-lg border">
        <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr_1fr] gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-medium text-muted-foreground uppercase">
          <span>Staff</span>
          <span>Role</span>
          <span>Status</span>
          <span>Stores</span>
        </div>
        <div className="divide-y">
          {staff.map((member) => (
            <div
              key={member._id}
              className="grid gap-3 px-4 py-3 md:grid-cols-[1.2fr_0.8fr_0.8fr_1fr]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{member.name || member.email}</p>
                <p className="truncate text-xs text-muted-foreground">{member.email}</p>
              </div>
              <select
                value={member.role}
                onChange={(event) => updateRole(member, event.target.value as StaffRole)}
                className="h-9 rounded-md border bg-background px-3 text-sm"
                disabled={
                  member.role === "owner" ||
                  member.role === "platform_admin" ||
                  busyId === member._id
                }
              >
                <option value={member.role}>{formatRole(member.role)}</option>
                {roles.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
              <select
                value={member.status}
                onChange={(event) =>
                  updateStatus(member, event.target.value as "invited" | "active" | "disabled")
                }
                className="h-9 rounded-md border bg-background px-3 text-sm"
                disabled={
                  member.role === "owner" || member.status === "invited" || busyId === member._id
                }
              >
                <option value="invited">Invited</option>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <p className="truncate text-sm text-muted-foreground">
                  {storeNames(stores, member.storeIds)}
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDisable(member)}
                  disabled={
                    member.status === "disabled" || member.role === "owner" || busyId === member._id
                  }
                  aria-label="Disable staff"
                >
                  <UserMinusIcon className="size-4" />
                </Button>
              </div>
            </div>
          ))}
          {staff.length === 0 && (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              No staff records yet.
            </div>
          )}
        </div>
      </div>

      <aside className="rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="size-4" />
          <h2 className="text-base font-semibold tracking-normal">Invite staff</h2>
        </div>
        <div className="mt-4 grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="staff-email">Email</Label>
            <Input
              id="staff-email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="staff-name">Name</Label>
            <Input id="staff-name" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="staff-role">Role</Label>
            <select
              id="staff-role"
              value={role}
              onChange={(event) => setRole(event.target.value as StaffRole)}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              {roles.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label>Store access</Label>
            <div className="grid gap-2 rounded-md border p-3">
              {stores.map((store) => (
                <label key={store._id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={storeIds.includes(store._id)}
                    onCheckedChange={(checked) => {
                      setStoreIds((current) =>
                        checked
                          ? [...new Set([...current, store._id])]
                          : current.filter((storeId) => storeId !== store._id),
                      );
                    }}
                  />
                  <span>{store.name}</span>
                </label>
              ))}
            </div>
          </div>
          <Button onClick={handleInvite} disabled={busyId === "invite" || storeIds.length === 0}>
            <UserPlusIcon className="size-4" />
            Invite staff
          </Button>
          {latestInviteLink && (
            <div className="rounded-md border bg-muted/35 p-3">
              <p className="text-sm font-medium">Invite link</p>
              <p className="mt-1 text-xs break-all text-muted-foreground">{latestInviteLink}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() =>
                  void copyText(latestInviteLink).then(() => toast.success("Invite link copied."))
                }
              >
                <CopyIcon className="size-4" />
                Copy link
              </Button>
            </div>
          )}
        </div>
      </aside>
    </section>
  );
}

function StaffSkeleton() {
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

function optionalValue(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function formatRole(role: string) {
  return role
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function storeNames(stores: Store[], storeIds: Id<"stores">[]) {
  const names = storeIds
    .map((storeId) => stores.find((store) => store._id === storeId)?.name)
    .filter((name): name is string => Boolean(name));
  return names.length ? names.join(", ") : "All merchant stores";
}

async function copyText(value: string) {
  if (!navigator.clipboard) {
    return;
  }

  await navigator.clipboard.writeText(value);
}
