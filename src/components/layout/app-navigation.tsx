"use client";

import { useRef } from "react";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  BarChart3,
  CalendarCheck,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  ReceiptText,
  Settings,
  SquareStack,
  UsersRound,
} from "lucide-react";

import { navigationItems } from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/domain";

const iconMap = {
  dashboard: LayoutDashboard,
  settlements: ReceiptText,
  maquinolas: SquareStack,
  subagents: UsersRound,
  cash: Banknote,
  expenses: CalendarClock,
  closure: CalendarCheck,
  reports: BarChart3,
  settings: Settings,
};

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DesktopNavigation({ userRole }: { userRole: UserRole }) {
  const pathname = usePathname();
  const visibleItems = navigationItems.filter((item) =>
    (item.roles as readonly UserRole[]).includes(userRole),
  );

  return (
    <nav className="space-y-1" aria-label="Navegación principal">
      {visibleItems.map((item) => {
        const Icon = iconMap[item.icon];
        const active = isActivePath(pathname, item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

type MobileNavigationProps = {
  logoutAction: () => Promise<void>;
  userRole: UserRole;
};

export function MobileNavigation({
  logoutAction,
  userRole,
}: MobileNavigationProps) {
  const pathname = usePathname();
  const visibleItems = navigationItems.filter((item) =>
    (item.roles as readonly UserRole[]).includes(userRole),
  );

  const menu = useRef<HTMLDialogElement>(null);
  const primary = visibleItems
    .filter((i) =>
      [
        "/dashboard",
        "/rendiciones",
        "/maquinolas",
        "/caja",
        "/reportes",
      ].includes(i.href),
    )
    .slice(0, 4);
  const rest = visibleItems.filter((i) => !primary.includes(i));
  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {primary.map((i) => {
        const Icon = iconMap[i.icon];
        return (
          <Link
            key={i.href}
            href={i.href}
            prefetch={false}
            aria-current={isActivePath(pathname, i.href) ? "page" : undefined}
            className="mobile-item"
          >
            <Icon size={20} aria-hidden />
            {i.href === "/rendiciones" ? "Rendir" : i.label}
          </Link>
        );
      })}
      <button
        aria-haspopup="dialog"
        className="mobile-item"
        aria-current={
          rest.some((i) => isActivePath(pathname, i.href)) ? "page" : undefined
        }
        onClick={() => menu.current?.showModal()}
      >
        <Menu size={20} aria-hidden />
        Más
      </button>
      <dialog
        ref={menu}
        aria-label="Más opciones"
        className="mx-auto mb-0 mt-auto w-full rounded-t-2xl p-5 backdrop:bg-slate-950/50"
      >
        <div className="flex items-center justify-between">
          <h2>Más opciones</h2>
          <button
            aria-label="Cerrar menú"
            className="p-3"
            onClick={() => menu.current?.close()}
          >
            <X />
          </button>
        </div>
        {rest.map((i) => {
          const Icon = iconMap[i.icon];
          return (
            <Link
              key={i.href}
              className="flex items-center gap-3 border-b py-4"
              onClick={() => menu.current?.close()}
              href={i.href}
            >
              <Icon size={20} />
              {i.label}
            </Link>
          );
        })}
        <form action={logoutAction}>
          <button className="flex gap-3 py-4">
            <LogOut />
            Salir
          </button>
        </form>
      </dialog>
    </nav>
  );
}
