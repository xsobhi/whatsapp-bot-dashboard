"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronsUpDownIcon,
  CogIcon,
  GroupIcon,
  HashIcon,
  HistoryIcon,
  KeyRoundIcon,
  LanguagesIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MessagesSquareIcon,
  MoonIcon,
  PlusIcon,
  RefreshCcwIcon,
  ServerIcon,
  SunIcon,
  TargetIcon,
  UserIcon,
  UserXIcon,
  UsersIcon,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { CreateBotDialog } from "@/components/create-bot-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/status-dot";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useBots } from "@/lib/bots";
import { useI18n } from "@/lib/i18n/provider";
import type { TKey } from "@/lib/i18n/dict";
import { useCurrentUser } from "@/lib/user";

export function AppSidebar() {
  const { t, locale, setLocale, dir } = useI18n();
  const { bots, activeBot, setActiveBot, loading } = useBots();
  const { setTheme, theme } = useTheme();
  const user = useCurrentUser();
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const isActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(href));

  // Close the mobile sheet after navigation so the click feels "destructive"
  // instead of stranding the user on the sidebar.
  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const sections: { label: TKey; items: { href: string; key: TKey; icon: typeof LayoutDashboardIcon }[] }[] = [
    {
      label: "nav_overview",
      items: [
        { href: "/", key: "dashboard", icon: LayoutDashboardIcon },
        { href: "/bots", key: "bots", icon: ServerIcon },
      ],
    },
    {
      label: "nav_configuration",
      items: [
        { href: "/editor/schedules", key: "schedules", icon: MessagesSquareIcon },
        { href: "/editor/source-groups", key: "source_groups", icon: GroupIcon },
        { href: "/editor/target-group", key: "target_group", icon: TargetIcon },
        { href: "/editor/refresh-groups", key: "refresh_groups", icon: HashIcon },
        { href: "/editor/excluded", key: "excluded_members", icon: UserXIcon },
        { href: "/editor/keywords", key: "keywords", icon: KeyRoundIcon },
      ],
    },
    {
      label: "nav_operations",
      items: [
        { href: "/refresh-services", key: "refresh_services", icon: RefreshCcwIcon },
        { href: "/migration-history", key: "migration_history", icon: HistoryIcon },
        { href: "/settings", key: "settings", icon: CogIcon },
      ],
    },
  ];

  return (
    <Sidebar collapsible="icon" side={dir === "rtl" ? "right" : "left"}>
      <SidebarHeader className="gap-2 border-b">
        <div className="px-1 pt-1 group-data-[collapsible=icon]:hidden">
          <BrandMark size="md" />
        </div>
        <div className="hidden justify-center pt-1 group-data-[collapsible=icon]:flex">
          <BrandMark size="sm" />
        </div>

        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-7 rounded-md">
                    <AvatarFallback className="rounded-md bg-gradient-to-br from-primary/30 to-chart-2/30 text-[11px] font-medium uppercase text-foreground">
                      {activeBot?.name?.slice(0, 2) || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-start text-sm leading-tight">
                    {loading ? (
                      <Skeleton className="h-4 w-20" />
                    ) : (
                      <>
                        <span className="truncate font-medium">{activeBot?.name || t("no_bot")}</span>
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {activeBot && <StatusDot status={activeBot.status} size="xs" />}
                          <span className="truncate">
                            {activeBot ? t(`status_${activeBot.status}` as TKey) : t("select_bot")}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                  <ChevronsUpDownIcon className="ms-1 size-4 opacity-60" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="min-w-60 rounded-md"
                align="start"
                side={isMobile ? "bottom" : "right"}
                sideOffset={8}
              >
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                  {t("bots")}
                </DropdownMenuLabel>
                <DropdownMenuGroup>
                  {bots.map((b) => (
                    <DropdownMenuItem
                      key={b.id}
                      onSelect={() => {
                        setActiveBot(b.id);
                        closeMobile();
                      }}
                      className="gap-2"
                    >
                      <StatusDot status={b.status} size="xs" />
                      <span className="flex-1 truncate">{b.name}</span>
                      {b.id === activeBot?.id && <CheckIcon className="size-4 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <CreateBotDialog>
                    <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="gap-2">
                      <PlusIcon className="size-4" />
                      {t("new_bot")}
                    </DropdownMenuItem>
                  </CreateBotDialog>
                  <DropdownMenuItem asChild>
                    <Link href="/bots" onClick={closeMobile} className="gap-2">
                      <ArrowUpRightIcon className="size-4" />
                      {t("manage_all")}
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {sections.map((section) => (
          <SidebarGroup key={section.label}>
            <SidebarGroupLabel>{t(section.label)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={isActive(item.href)} tooltip={t(item.key)}>
                      <Link href={item.href} onClick={closeMobile}>
                        <item.icon />
                        <span>{t(item.key)}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {user?.role === "SUPER_ADMIN" && (
          <SidebarGroup>
            <SidebarGroupLabel>{t("nav_admin")}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={isActive("/admin/users")} tooltip={t("users")}>
                    <Link href="/admin/users" onClick={closeMobile}>
                      <UsersIcon />
                      <span>{t("users")}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-7 rounded-md">
                    <AvatarFallback className="rounded-md bg-gradient-to-br from-chart-2/30 to-chart-4/30 text-[11px] font-medium uppercase text-foreground">
                      {user?.username?.slice(0, 2) || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-start text-sm leading-tight">
                    <span className="truncate font-medium">{user?.username || t("profile")}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user?.role?.toLowerCase().replace("_", " ") || ""}
                    </span>
                  </div>
                  <ChevronsUpDownIcon className="ms-1 size-4 opacity-60" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="min-w-56 rounded-md" align="end" side="top" sideOffset={8}>
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                  {t("profile")}
                </DropdownMenuLabel>
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link href="/profile" onClick={closeMobile} className="gap-2">
                      <UserIcon className="size-4" />
                      {t("profile")}
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => setTheme(theme === "dark" ? "light" : "dark")} className="gap-2">
                    {theme === "dark" ? <SunIcon className="size-4" /> : <MoonIcon className="size-4" />}
                    {theme === "dark" ? "Light" : "Dark"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setLocale(locale === "en" ? "ar" : "en")} className="gap-2">
                    <LanguagesIcon className="size-4" />
                    {locale === "en" ? "العربية" : "English"}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a href="/logout" className="gap-2 text-destructive focus:text-destructive">
                    <LogOutIcon className="size-4" />
                    {t("logout")}
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
