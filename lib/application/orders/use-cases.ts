import type { OrderSubmissionPort, SubmitAiOrderInput, SubmitWebOrderInput } from "@/lib/ports/order-submission";

export function createOrderSubmissionUseCases(port: OrderSubmissionPort) {
  return {
    submitWebOrder: (input: SubmitWebOrderInput) => port.submitWebOrder(input),
    submitAiOrder: (input: SubmitAiOrderInput) => port.submitAiOrder(input),
  };
}
