"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

type HeaderNavigationItem = {
  href: string;
  label: ReactNode;
  icon?: ReactNode;
  className?: string;
  badge?: ReactNode;
  cartTarget?: boolean;
};

export function SiteHeader({
  brand,
  navigation,
  actions,
  promotion,
}: {
  brand: ReactNode;
  navigation: HeaderNavigationItem[];
  actions?: ReactNode;
  promotion?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const isActive = (route: string) =>
    route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`);

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <button className="brand" type="button" onClick={() => router.push("/")}>
          {brand}
        </button>
        <nav className="site-nav" aria-label="主导航">
          {navigation.map((item) => (
            <button
              key={item.href}
              type="button"
              className={`${item.className ?? ""}${isActive(item.href) ? " is-active" : ""}`.trim()}
              data-cart-target={item.cartTarget ? "" : undefined}
              aria-current={isActive(item.href) ? "page" : undefined}
              onClick={() => router.push(item.href)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge}
            </button>
          ))}
        </nav>
        <div className="site-header__actions">{actions}</div>
      </div>
      {promotion}
    </header>
  );
}
