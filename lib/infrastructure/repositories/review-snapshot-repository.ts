import "server-only";
import { readProductReviewSnapshot } from "@/lib/catalog/reviews";
import type { ReviewSnapshotReader } from "@/lib/ports/review-analysis";

export const reviewSnapshotRepository: ReviewSnapshotReader = {
  read: readProductReviewSnapshot,
};
