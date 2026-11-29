import { normalizeIdentifier } from "@/lib/common/text";
import type { CatalogReview, ProductSearchIntent } from "@/lib/domain/catalog/types";
import type {
  ReviewAnalysisProgress,
  ReviewAnalysisReport,
  ReviewCitation,
  ReviewFinding,
} from "@/lib/domain/reviews/types";

export const REVIEW_CHUNK_SIZE = 4000;
export const REVIEW_BATCH_MAX = 8;
export const REVIEW_BATCH_CHARACTERS = 12000;
const MAX_FINDINGS = 120;

export type ReviewObservation = {
  review: CatalogReview;
  polarity: ReviewFinding["polarity"];
  topic: string;
  statement: string;
  evidence: string;
};

export function groupsOfReviews(reviews: CatalogReview[]): CatalogReview[][] {
  const groups: CatalogReview[][] = [];
  let group: CatalogReview[] = [],
    length = 0;
  for (const review of reviews) {
    if (Array.from(review.content).length > REVIEW_CHUNK_SIZE) {
      if (group.length) groups.push(group);
      groups.push([review]);
      group = [];
      length = 0;
      continue;
    }
    if (
      group.length &&
      (group.length >= REVIEW_BATCH_MAX || length + review.content.length > 10000)
    ) {
      groups.push(group);
      group = [];
      length = 0;
    }
    group.push(review);
    length += review.content.length;
  }
  if (group.length) groups.push(group);
  return groups;
}

export function mergeReviewObservations(
  progress: Pick<ReviewAnalysisProgress, "findings" | "droppedFindings">,
  observations: ReviewObservation[],
): void {
  for (const item of observations) {
    const key = `${item.polarity}:${normalizeIdentifier(item.topic)}`;
    let finding = progress.findings.find((candidate) => candidate.key === key);
    if (!finding) {
      if (progress.findings.length >= MAX_FINDINGS) {
        progress.droppedFindings += 1;
        continue;
      }
      finding = {
        key,
        polarity: item.polarity,
        topic: item.topic,
        statement: item.statement,
        reviewIds: [],
        citations: [],
      };
      progress.findings.push(finding);
    }
    if (!finding.reviewIds.includes(item.review.id)) finding.reviewIds.push(item.review.id);
    if (
      finding.citations.length < 3 &&
      !finding.citations.some((citation) => citation.reviewId === item.review.id)
    )
      finding.citations.push({
        reviewId: item.review.id,
        reviewer: item.review.reviewer,
        rating: item.review.rating,
        reviewedAt: item.review.reviewedAt,
        quote: item.evidence,
      });
  }
}

export function buildReviewReport(
  progress: ReviewAnalysisProgress,
  question: string,
  reused = false,
): ReviewAnalysisReport {
  const total = progress.snapshot?.total ?? 0;
  const complete =
    (progress.status === "complete" || progress.status === "empty") &&
    progress.analyzedCount === total;
  const insights = (polarity: ReviewFinding["polarity"]) =>
    progress.findings
      .filter((finding) => finding.polarity === polarity)
      .sort((a, b) => b.reviewIds.length - a.reviewIds.length || a.topic.localeCompare(b.topic))
      .slice(0, 6)
      .map((finding) => ({
        topic: finding.topic,
        statement: finding.statement,
        mentionCount: finding.reviewIds.length,
        citations: finding.citations,
      }));
  const limitations = [
    "评论反映买家体验，不能替代官方规格或质量鉴定；主题提及数不是故障率。",
    "本次按首次读取时的评论编号范围分析；后续新增或编辑的评论需刷新后重新查看。",
  ];
  if (!complete)
    limitations.unshift(
      progress.error || "分析尚未完成，以下仅代表已分析部分，不能视为全部评论结论。",
    );
  if (progress.analyzedCount > 0 && progress.analyzedCount < 5)
    limitations.push("已分析评论较少，结论参考性有限。");
  if (progress.droppedFindings)
    limitations.push(
      `为控制汇总大小，有 ${progress.droppedFindings} 项提炼观点未在主题列表中展开；这不影响原评论的读取覆盖计数。`,
    );
  if (progress.findings.length > 18)
    limitations.push("报告展示主要主题及部分原文引用，不代表已经列出每条评论的所有观点。");
  if (progress.rejectedEvidence)
    limitations.push(`有 ${progress.rejectedEvidence} 项无法核实原文引用的模型观点已剔除。`);
  return {
    analysisId: progress.analysisId,
    productId: progress.productId,
    productName: progress.productName,
    question,
    status: progress.status,
    snapshotAt: progress.snapshot?.asOf ?? progress.startedAt,
    updatedAt: progress.updatedAt,
    total,
    readCount: progress.readCount,
    analyzedCount: progress.analyzedCount,
    complete,
    ratingCounts: progress.ratingCounts,
    positives: insights("positive"),
    negatives: insights("negative"),
    mixed: insights("mixed"),
    limitations,
    canContinue: progress.status === "partial" && progress.errorCode !== "source_changed",
    reused,
  };
}

export function hasReviewEvidence(content: string, evidence: string): boolean {
  return content.includes(evidence);
}

export function reviewQuestionContext(
  progress: ReviewAnalysisProgress,
  question: string,
  requirements?: ProductSearchIntent,
) {
  return {
    question,
    requirements,
    analyzedCount: progress.analyzedCount,
    total: progress.snapshot?.total,
    complete: progress.status === "complete",
    findings: [...progress.findings]
      .sort((a, b) => b.reviewIds.length - a.reviewIds.length)
      .slice(0, 48)
      .map((finding) => ({
        key: finding.key,
        topic: finding.topic,
        statement: finding.statement,
        mentions: finding.reviewIds.length,
        citations: finding.citations,
      })),
  };
}

export type ReviewQuestionContext = ReturnType<typeof reviewQuestionContext>;

export function answerCitations(
  context: ReviewQuestionContext,
  findingKeys: string[],
): ReviewCitation[] | null {
  const findings = new Map(context.findings.map((finding) => [finding.key, finding]));
  if (!findingKeys.length || findingKeys.some((key) => !findings.has(key))) return null;
  const citations = findingKeys.flatMap((key) => findings.get(key)!.citations.slice(0, 1));
  return [...new Map(citations.map((citation) => [citation.reviewId, citation])).values()];
}
