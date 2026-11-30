import type { ReviewSnapshotReader } from "@/lib/ports/review-analysis";

export function createReviewSnapshotUseCase(reader: ReviewSnapshotReader) {
  return {
    read: (productId: string, pageSize: number, cursor?: string) =>
      reader.read(productId, pageSize, cursor),
  };
}
