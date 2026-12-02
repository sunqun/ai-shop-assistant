"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FlashSaleReservation } from "@/contracts/flash-sale";
import { cancelFlashSaleReservation, listFlashSaleReservations } from "../client/flash-sale-api";

export function useFlashSale(userid: string | undefined) {
  const owner = useRef(userid);
  owner.current = userid;
  const [state, setState] = useState<{ userid: string | undefined; rows: FlashSaleReservation[] }>({ userid, rows: [] });
  const reservations = state.userid === userid ? state.rows : [];
  const [error, setError] = useState("");
  const [canceling, setCanceling] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const fetching = useRef<string | null>(null);
  const dismissed = useRef(new Set<string>());
  const accept = useCallback((row: FlashSaleReservation) => {
    const currentOwner = owner.current;
    if (!currentOwner) return;
    if (dismissed.current.has(row.reservationId)) return;
    setClockOffset(Date.parse(row.serverTime) - Date.now());
    setState((previous) => {
      const current = previous.userid === currentOwner ? previous.rows : [];
      const existing = current.find((value) => value.reservationId === row.reservationId);
      if (existing && existing.revision > row.revision) return previous;
      return { userid: currentOwner,
        rows: existing ? current.map((value) => value.reservationId === row.reservationId ? row : value) : [row, ...current] };
    });
  }, []);
  const refresh = useCallback(async () => {
    if (!userid || fetching.current === userid) return;
    fetching.current = userid;
    const result = await listFlashSaleReservations();
    if (fetching.current === userid) fetching.current = null;
    if (owner.current !== userid) return;
    if (result.success) {
      result.data.reservations.forEach(accept);
      setError("");
    } else setError(`${result.errorMsg} 未据此判定订单失败。`);
  }, [userid, accept]);

  useEffect(() => {
    dismissed.current.clear();
    setState({ userid, rows: [] });
    setError("");
    setCanceling(null);
    void refresh();
  }, [userid, refresh]);

  const pending = reservations.some((row) => ["scheduled", "processing"].includes(row.status));
  useEffect(() => {
    if (!userid || !pending) return;
    // Queries only: countdown completion never submits an order from the browser.
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [userid, pending, refresh]);

  async function cancel(id: string) {
    if (!userid || canceling) return;
    const currentOwner = userid;
    setCanceling(id);
    const result = await cancelFlashSaleReservation(id);
    if (owner.current !== currentOwner) return;
    if (result.success) {
      accept(result.data.reservation);
      setError("");
    } else {
      await refresh();
      if (owner.current !== currentOwner) return;
      setError(result.errorMsg);
    }
    setCanceling(null);
  }

  function clearFinished() {
    for (const row of reservations) {
      if (!["scheduled", "processing"].includes(row.status)) dismissed.current.add(row.reservationId);
    }
    setState((previous) => ({ ...previous, rows: previous.rows.filter((row) => !dismissed.current.has(row.reservationId)) }));
  }

  return { reservations, error, canceling, clockOffset, accept, refresh, cancel, clearFinished };
}
