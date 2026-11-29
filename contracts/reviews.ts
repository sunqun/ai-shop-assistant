export type ReviewCitation = {
  reviewId: string;
  reviewer: string;
  rating: number;
  reviewedAt: string;
  quote: string;
};



export type ReviewInsight = {
  topic: string;
  statement: string;
  mentionCount: number;
  citations: ReviewCitation[];
};

export type ReviewAnalysisReport = {
  analysisId: string;
  productId: string;
  productName: string;
  question: string;
  status: "running" | "partial" | "complete" | "empty";
  snapshotAt: string;
  updatedAt: string;
  total: number;
  readCount: number;
  analyzedCount: number;
  complete: boolean;
  ratingCounts: Record<string, number>;
  positives: ReviewInsight[];
  negatives: ReviewInsight[];
  mixed: ReviewInsight[];
  answer?: string;
  answerCitations?: ReviewCitation[];
  limitations: string[];
  canContinue: boolean;
  reused: boolean;
};
