"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { CheckCircle2Icon, ShieldCheckIcon } from "lucide-react";
import { Link, useTransitionRouter } from "next-view-transitions";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { AuthPageShell } from "@/features/auth/components/auth-page-shell";
import { api } from "@repo/backend/convex/_generated/api";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Input } from "@repo/ui/components/ui/input";
import { InputPassword } from "@repo/ui/components/ui/input-password";
import { Label } from "@repo/ui/components/ui/label";

type InviteMode = "signUp" | "signIn";
type InviteDetails = {
  email: string;
  name?: string;
  role: string;
  merchant: {
    name: string;
    slug: string;
  };
  stores: Array<{
    name: string;
    slug: string;
  }>;
  expiresAt?: number;
};

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={null}>
      <AcceptInviteContent />
    </Suspense>
  );
}

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("token") ?? "";
  const invite = useQuery(
    api.scan2order.staff.resolveInvite,
    inviteToken ? { inviteToken } : "skip",
  ) as InviteDetails | null | undefined;
  const acceptInvite = useMutation(api.scan2order.staff.acceptInvite);
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signIn } = useAuthActions();
  const router = useTransitionRouter();
  const [mode, setMode] = useState<InviteMode>("signUp");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function acceptCurrentUser() {
    setIsSubmitting(true);
    try {
      await acceptInvite({ inviteToken, name: optionalValue(name) });
      toast.success("Staff invite accepted.");
      router.push("/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to accept invite.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!invite) {
      return;
    }

    setIsSubmitting(true);
    const formData = new FormData();
    formData.set("flow", mode);
    formData.set("email", invite.email);
    formData.set("password", password);
    if (name.trim()) {
      formData.set("fullName", name.trim());
      formData.set("name", name.trim());
    }

    try {
      await signIn("password", formData);
      await acceptInvite({ inviteToken, name: optionalValue(name) });
      toast.success("Welcome to the staff workspace.");
      router.push("/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to join merchant.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthPageShell>
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheckIcon className="size-5" />
          </div>
          <CardTitle>Accept staff invitation</CardTitle>
          <CardDescription>
            Join an existing merchant workspace without creating a new merchant.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!inviteToken ? (
            <InviteState
              title="Invite link is missing"
              detail="Ask the merchant owner or manager for a fresh staff invite link."
            />
          ) : invite === undefined || isLoading ? (
            <InviteState title="Checking invite" detail="Verifying this staff invitation." />
          ) : invite === null ? (
            <InviteState
              title="Invite expired or invalid"
              detail="Ask the merchant owner or manager to create a new invite."
            />
          ) : isAuthenticated ? (
            <div className="grid gap-4">
              <InviteSummary invite={invite} />
              <div className="grid gap-2">
                <Label htmlFor="accept-name">Display name</Label>
                <Input
                  id="accept-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={invite.name ?? "Staff name"}
                />
              </div>
              <Button onClick={acceptCurrentUser} disabled={isSubmitting}>
                <CheckCircle2Icon className="size-4" />
                Accept invite
              </Button>
            </div>
          ) : (
            <form className="grid gap-4" onSubmit={handleSubmit}>
              <InviteSummary invite={invite} />
              <div className="grid grid-cols-2 rounded-md border p-1">
                <Button
                  type="button"
                  variant={mode === "signUp" ? "default" : "ghost"}
                  onClick={() => setMode("signUp")}
                >
                  New staff account
                </Button>
                <Button
                  type="button"
                  variant={mode === "signIn" ? "default" : "ghost"}
                  onClick={() => setMode("signIn")}
                >
                  Existing account
                </Button>
              </div>
              {mode === "signUp" && (
                <div className="grid gap-2">
                  <Label htmlFor="staff-name">Name</Label>
                  <Input
                    id="staff-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={invite.name ?? "Staff name"}
                  />
                </div>
              )}
              <div className="grid gap-2">
                <Label>Email</Label>
                <Input value={invite.email} disabled />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="staff-password">Password</Label>
                <InputPassword
                  id="staff-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                />
              </div>
              <Button type="submit" disabled={isSubmitting || password.length < 8}>
                {mode === "signUp" ? "Create account and join" : "Sign in and join"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
      <p className="px-6 text-center text-sm text-muted-foreground">
        Opening your own restaurant? <Link href="/sign-up">Create a merchant workspace</Link>
      </p>
    </AuthPageShell>
  );
}

function InviteSummary({ invite }: { invite: InviteDetails }) {
  return (
    <div className="rounded-lg border bg-muted/35 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{formatRole(invite.role)}</Badge>
        <Badge variant="outline">{invite.merchant.name}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Store access: {invite.stores.map((store) => store.name).join(", ") || "Merchant stores"}
      </p>
    </div>
  );
}

function InviteState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-lg border border-dashed p-6 text-center">
      <h1 className="text-base font-semibold tracking-normal">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </div>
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
