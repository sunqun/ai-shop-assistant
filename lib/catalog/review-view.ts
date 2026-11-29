import type { RowDataPacket } from "mysql2/promise";
import type { CatalogReview } from "./types";

export type ReviewRow = RowDataPacket & {
  review_id: string | number;
  reviewer_name: string;
  rating: string | number;
  content: string;
  reviewed_at: string | Date;
};

function redactText(value: string): string {
  return value
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[已隐藏联系方式]")
    .replace(/(?:\+?\d[\d\s-]{7,}\d)/g, "[已隐藏联系方式]")
    .replace(/(?:地址|住址)[:：]?[^，。；;\n]{4,}/g, "[已隐藏地址]");
}

function redactReviewer(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "匿名用户";
  return `${trimmed.slice(0, 1)}${trimmed.length > 1 ? "**" : ""}`;
}

export function mapReview(row: ReviewRow): CatalogReview {
  return {
    id: String(row.review_id),
    reviewer: redactReviewer(row.reviewer_name),
    rating: Number(row.rating),
    content: redactText(row.content),
    reviewedAt: row.reviewed_at instanceof Date ? row.reviewed_at.toISOString().slice(0, 10) : String(row.reviewed_at),
  };
}
