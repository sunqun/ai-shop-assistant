"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { useFlashSale } from "../hooks/use-flash-sale";
import { formatMoney } from "../format";
import styles from "./flash-sale-reservations.module.css";

export function FlashSaleReservations({ controller }: { controller: ReturnType<typeof useFlashSale> }) {
  const [now, setNow] = useState(Date.now());
  const waiting = controller.reservations.some((row) => row.status === "scheduled");
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [waiting]);

  return (
    <div className={styles.list} aria-label="福袋抢购预约">
      {controller.reservations.map((row) => {
        const remaining = Math.max(0, Math.ceil((Date.parse(row.executeAt) - now - controller.clockOffset) / 1000));
        const countdown = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
        return (
          <article className={styles.card} key={row.reservationId}>
            <strong>{row.product.name} × 1</strong>
            <span>商品 {formatMoney(row.price.subtotalMinor / 100, "TWD")} · 优惠 {formatMoney(row.price.discountMinor / 100, "TWD")} · 运费 {formatMoney(row.price.shippingMinor / 100, "TWD")}</span>
            <span>预计实付 <strong>{formatMoney(row.price.totalDueMinor / 100, "TWD")}</strong></span>
            <small>执行时间：{new Date(row.executeAt).toLocaleString("zh-CN", { hour12: false })}</small>
            {row.status === "scheduled" ? (
              <div className={styles.countdown} role="timer" aria-label="抢购倒计时">
                {remaining > 0 ? `距自动抢购 ${countdown}` : "已到执行时间，等待服务端处理…"}
              </div>
            ) : null}
            <p role="status">{row.message}</p>
            {row.orderGroupId ? <span>订单编号：{row.orderGroupId}</span> : null}
            <div className={styles.actions}>
              {row.canCancel ? <button type="button" disabled={controller.canceling === row.reservationId} onClick={() => void controller.cancel(row.reservationId)}>
                {controller.canceling === row.reservationId ? "正在取消…" : "取消抢购"}
              </button> : null}
              <Link href={`/products/detail?productId=${encodeURIComponent(row.product.id)}`}>商品详情</Link>
              {row.orderGroupId ? <Link href="/orders">查看订单</Link> : null}
            </div>
          </article>
        );
      })}
      {controller.error ? <div role="alert" className={styles.error}>
        {controller.error} <button type="button" onClick={() => void controller.refresh()}>重新连接</button>
      </div> : null}
    </div>
  );
}
