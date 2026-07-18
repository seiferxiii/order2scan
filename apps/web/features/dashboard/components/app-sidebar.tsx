"use client";

import {
  BarChart3Icon,
  ChefHatIcon,
  LayoutDashboardIcon,
  LifeBuoyIcon,
  ShieldCheckIcon,
  ReceiptTextIcon,
  SendIcon,
  Settings2Icon,
  StoreIcon,
  TablePropertiesIcon,
  TerminalIcon,
  UtensilsIcon,
} from "lucide-react";
import { Link } from "next-view-transitions";
import * as React from "react";

import { NavMain } from "@/features/dashboard/components/nav-main";
import { NavProjects } from "@/features/dashboard/components/nav-projects";
import { NavSecondary } from "@/features/dashboard/components/nav-secondary";
import { NavUser } from "@/features/dashboard/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@repo/ui/components/ui/sidebar";

const data = {
  user: {
    name: "shadcn",
    email: "m@example.com",
    avatar: "/avatars/shadcn.jpg",
  },
  navMain: [
    {
      title: "Dashboard",
      url: "/dashboard",
      icon: <LayoutDashboardIcon />,
      isActive: true,
    },
    {
      title: "Kitchen",
      url: "/kitchen",
      icon: <ChefHatIcon />,
    },
    {
      title: "Cashier",
      url: "/cashier",
      icon: <ReceiptTextIcon />,
    },
    {
      title: "Operations",
      url: "#",
      icon: <StoreIcon />,
      items: [
        {
          title: "Stores",
          url: "/stores",
        },
        {
          title: "Tables",
          url: "/tables",
        },
        {
          title: "Menu",
          url: "/menu",
        },
        {
          title: "Staff",
          url: "/staff",
        },
      ],
    },
    {
      title: "Reports",
      url: "/reports",
      icon: <BarChart3Icon />,
      items: [
        {
          title: "Sales",
          url: "/reports",
        },
        {
          title: "Subscriptions",
          url: "/subscriptions",
        },
      ],
    },
    {
      title: "Platform admin",
      url: "/platform",
      icon: <ShieldCheckIcon />,
    },
  ],
  navSecondary: [
    {
      title: "Support",
      url: "#",
      icon: <LifeBuoyIcon />,
    },
    {
      title: "Feedback",
      url: "#",
      icon: <SendIcon />,
    },
  ],
  projects: [
    {
      name: "Customer ordering",
      url: "/order",
      icon: <UtensilsIcon />,
    },
    {
      name: "Table QR",
      url: "/tables",
      icon: <TablePropertiesIcon />,
    },
    {
      name: "Settings",
      url: "#",
      icon: <Settings2Icon />,
    },
  ],
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/dashboard">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <TerminalIcon className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">Scan2Order</span>
                  <span className="truncate text-xs">Restaurant MVP</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
        <NavProjects projects={data.projects} />
        <NavSecondary items={data.navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={data.user} />
      </SidebarFooter>
    </Sidebar>
  );
}
