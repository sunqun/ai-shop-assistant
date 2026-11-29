import type { ShoppingTaskRepository } from "@/lib/ports/repositories/shopping-task-repository";

export function createShoppingTaskUseCases<
  TCreateInput,
  TTask,
  TRecord,
  TAction,
  TConfirmation,
>(repository: ShoppingTaskRepository<TCreateInput, TTask, TRecord, TAction, TConfirmation>) {
  return {
    create(input: TCreateInput) {
      return repository.create(input);
    },
    get(userid: string, taskId: string) {
      return repository.get(userid, taskId);
    },
    getActive(userid: string) {
      return repository.getActive(userid);
    },
    update<T>(userid: string, taskId: string, mutate: (task: TRecord) => Promise<T> | T) {
      return repository.update(userid, taskId, mutate);
    },
    act(userid: string, taskId: string, action: TAction, confirmation?: TConfirmation) {
      return confirmation === undefined
        ? repository.act(userid, taskId, action)
        : repository.act(userid, taskId, action, confirmation);
    },
    toView(task: TRecord) {
      return repository.toView(task);
    },
  };
}
