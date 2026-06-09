"use client";

import { AppSidebar } from "@/components/app-sidebar";
import { CommandPalette } from "@/components/command-palette";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Kbd } from "@/components/kbd";
import { BotsProvider } from "@/lib/bots";
import { Breadcrumb } from "@/components/breadcrumb";

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <BotsProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <SidebarTrigger className="-ms-1" />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb />
            <div className="ms-auto hidden items-center gap-1 text-xs text-muted-foreground md:flex">
              <span className="hidden sm:inline">Press</span>
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </div>
          </header>
          <main className="flex-1 overflow-auto">
            <div className="mx-auto w-full max-w-7xl p-6 md:p-8 rise-in">
              {children}
            </div>
          </main>
          <CommandPalette />
        </SidebarInset>
      </SidebarProvider>
    </BotsProvider>
  );
}
