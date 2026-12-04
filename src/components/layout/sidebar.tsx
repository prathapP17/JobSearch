"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard, Search, Building2, Compass, UserRound, FileText, SlidersHorizontal, Mail,
  KanbanSquare, LineChart, Database, Settings, Menu, X, Globe2,
} from "lucide-react";
import { NAV_ITEMS } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/lib/cn";

const ICONS = { LayoutDashboard, Search, Building2, Compass, UserRound, FileText, SlidersHorizontal, Mail, KanbanSquare, LineChart, Database, Settings };

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:hidden">
        <Brand />
        <button aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} className="rounded-md p-2 hover:bg-surface-2">
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-border bg-surface transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="hidden h-14 items-center border-b border-border px-4 lg:flex"><Brand /></div>
        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main">
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px]",
                      active ? "bg-accent-soft font-medium text-accent" : "text-text/80 hover:bg-surface-2 hover:text-text",
                    )}
                  >
                    <Icon size={16} strokeWidth={1.8} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted">
          <span title="All data is stored on this computer">Local · private</span>
          <ThemeToggle />
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-accent-text"><Globe2 size={16} /></span>
      <span className="text-[14px]">Career Intelligence</span>
    </Link>
  );
}
