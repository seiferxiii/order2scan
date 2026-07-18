"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { LogOutIcon, UserCircleIcon } from "lucide-react";
import { useTransitionRouter } from "next-view-transitions";

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@repo/ui/components/ui/sidebar";

export function NavUser() {
  const router = useTransitionRouter();
  const { signOut } = useAuthActions();

  async function handleSignOut() {
    await signOut();
    router.replace("/sign-in");
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" onClick={handleSignOut}>
          <UserCircleIcon className="size-5" />
          <div className="grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">Staff session</span>
            <span className="truncate text-xs">Sign out when service ends</span>
          </div>
          <LogOutIcon className="ml-auto size-4" />
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
