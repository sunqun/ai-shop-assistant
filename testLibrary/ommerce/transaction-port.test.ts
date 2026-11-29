// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  begin: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn(),
  release: vi.fn(),
  getConnection: vi.fn(),
}));
vi.mock("@/lib/infrastructure/db/pool", () => ({
  getDbPool: () => ({ getConnection: mocks.getConnection }),
}));
import { transactions, transactionConnection } from "@/lib/infrastructure/transaction";
import type { TransactionContext } from "@/lib/ports/transaction";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getConnection.mockResolvedValue({
    beginTransaction: mocks.begin,
    commit: mocks.commit,
    rollback: mocks.rollback,
    release: mocks.release,
  });
});

describe("基础设施事务生命周期", () => {
  it("成功提交并释放连接，结束后 context 失效", async () => {
    let context: TransactionContext | undefined;
    expect(
      await transactions.run(async (tx) => {
        context = tx;
        expect(transactionConnection(tx)).toBeTruthy();
        return "ok";
      })
    ).toBe("ok");
    expect(mocks.begin).toHaveBeenCalledOnce();
    expect(mocks.commit).toHaveBeenCalledOnce();
    expect(mocks.rollback).not.toHaveBeenCalled();
    expect(mocks.release).toHaveBeenCalledOnce();
    expect(() => transactionConnection(context!)).toThrow("TRANSACTION_CONTEXT_UNAVAILABLE");
  });
  it("写入失败时回滚并释放连接", async () => {
    await expect(
      transactions.run(async () => {
        throw new Error("write failed");
      })
    ).rejects.toThrow("write failed");
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(mocks.rollback).toHaveBeenCalledOnce();
    expect(mocks.release).toHaveBeenCalledOnce();
  });
  it("提交结果不确定时保留原异常且不自动重放", async () => {
    mocks.commit.mockRejectedValue(new Error("commit uncertain"));
    mocks.rollback.mockRejectedValue(new Error("connection lost"));
    const work = vi.fn(async () => "result");
    await expect(transactions.run(work)).rejects.toThrow("commit uncertain");
    expect(work).toHaveBeenCalledOnce();
    expect(mocks.getConnection).toHaveBeenCalledOnce();
    expect(mocks.release).toHaveBeenCalledOnce();
  });
  it("普通只读查询不开事务", async () => {
    expect(await transactions.read(async () => "view")).toBe("view");
    expect(mocks.begin).not.toHaveBeenCalled();
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(mocks.release).toHaveBeenCalledOnce();
  });
});
