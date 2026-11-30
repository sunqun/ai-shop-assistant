"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SiteHeader as LayoutSiteHeader } from "@/components/layout/site-header";
import { LanguageSelector } from "@/components/language-provider";
import { LoginButton } from "@/features/auth";
import { CartCount } from "@/features/cart";
import { getStoreConfigRequest } from "@/features/catalog";
import { Bot, Check, ShoppingCart, Store, Tag } from "lucide-react";

type PromotionRule = { id: string; label: string };

export function SiteHeader() {
  const pathname = usePathname();
  const [promotionRules, setPromotionRules] = useState<PromotionRule[]>([]);

  useEffect(() => {
    async function loadStoreConfig() {
      const result = await getStoreConfigRequest();
      if (!result.success) return;
      setPromotionRules(result.data?.promotionRules || []);
    }
    void loadStoreConfig();
  }, []);

  const promotion = pathname === "/" ? (
    <div className="site-header__promo" role="status" aria-label="当前优惠">
      <span className="site-header__promo-label">
        <Tag size={12} /> 优惠
      </span>
      {promotionRules.length ? (
        <div className="site-header__promo-list">
          {promotionRules.slice(0, 3).map((rule) => (
            <span key={rule.id} className="site-header__promo-item">
              <Check size={11} strokeWidth={3} /> {rule.label}
            </span>
          ))}
        </div>
      ) : (
        <span className="site-header__promo-item">正在读取优惠信息…</span>
      )}
    </div>
  ) : null;

  return (
    <LayoutSiteHeader
      brand={<><Store size={20} strokeWidth={2.2} aria-hidden="true" /><span>AI 商城</span></>}
      navigation={[
        { href: "/", label: "商品" },
        { href: "/orders", label: "订单" },
        { href: "/assistant", label: "AI 助手", icon: <Bot size={15} style={{ marginRight: 6 }} aria-hidden="true" /> },
        {
          href: "/cart",
          label: "购物车",
          className: "cart-link",
          cartTarget: true,
          icon: <ShoppingCart size={17} strokeWidth={2.1} aria-hidden="true" />,
          badge: <CartCount />,
        },
      ]}
      actions={<><LanguageSelector /><LoginButton /></>}
      promotion={promotion}
    />
  );
}
