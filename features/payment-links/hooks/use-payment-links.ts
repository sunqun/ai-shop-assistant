import { useEffect, useState } from "react";
import { showToast } from "@/lib/client/toast";
import {
  createPaymentLinkRequest,
  deletePaymentLinkRequest,
  listPaymentLinksRequest,
} from "../client/api";
import type { PaymentLinkView } from "../types";
type PaymentLinkProduct = { id: string; stock: number };

export function usePaymentLinks(user: unknown, quantity: number) {
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkView[]>([]);
  const [creatingPaymentLinkId, setCreatingPaymentLinkId] = useState<string | null>(null);
  const [deletingPaymentLinkId, setDeletingPaymentLinkId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setPaymentLinks([]);
      return;
    }
    let cancelled = false;
    void listPaymentLinksRequest().then((result) => {
      if (cancelled) return;
      setPaymentLinks(result.success ? result.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function createPaymentLink(product: PaymentLinkProduct) {
    if (!product.stock) {
      showToast("该商品暂时缺货。", "info");
      return;
    }
    setCreatingPaymentLinkId(product.id);
    try {
      const result = await createPaymentLinkRequest(product.id, quantity);
      if (result.success) {
        setPaymentLinks((current) => [result.data, ...current.filter((item) => item.linkId !== result.data.linkId)]);
        showToast("支付短链已生成。", "success");
      }
    } finally {
      setCreatingPaymentLinkId(null);
    }
  }

  async function removePaymentLink(link: PaymentLinkView) {
    setDeletingPaymentLinkId(link.linkId);
    try {
      const result = await deletePaymentLinkRequest(link.linkId);
      if (result.success) {
        setPaymentLinks((current) => current.filter((item) => item.linkId !== link.linkId));
        showToast("支付短链已删除。", "success");
      }
    } finally {
      setDeletingPaymentLinkId(null);
    }
  }

  return { paymentLinks, creatingPaymentLinkId, deletingPaymentLinkId, createPaymentLink, removePaymentLink };
}
