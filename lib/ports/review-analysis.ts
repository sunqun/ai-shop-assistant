export type ReviewAnalysisInput = {
  userid: string;
  taskId: string;
  question: string;
  refresh?: boolean;
};

export type ReviewAnalysisPort<TResult> = {
  analyze(input: ReviewAnalysisInput): Promise<TResult>;
};
