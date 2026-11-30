import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { getDbPool } from "@/lib/infrastructure/db/pool";
import type { TransactionContext, TransactionPort } from "@/lib/ports/transaction";

const connections = new WeakMap<TransactionContext, PoolConnection>();

export function transactionConnection(context: TransactionContext): PoolConnection {
  const connection = connections.get(context);
  if (!connection) throw new Error("TRANSACTION_CONTEXT_UNAVAILABLE");
  return connection;
}

async function execute<T>(
  transactional: boolean,
  work: (context: TransactionContext) => Promise<T>
): Promise<T> {
  const connection = await getDbPool().getConnection();
  const context = Object.freeze({}) as TransactionContext;
  connections.set(context, connection);
  try {
    if (transactional) await connection.beginTransaction();
    const result = await work(context);
    if (transactional) await connection.commit();
    return result;
  } catch (error) {
    if (transactional) {
      try {
        await connection.rollback();
      } catch {
        /* Preserve the original failure, including an uncertain commit. */
      }
    }
    throw error;
  } finally {
    connections.delete(context);
    connection.release();
  }
}

export const transactions: TransactionPort = {
  run: (work) => execute(true, work),
  read: (work) => execute(false, work),
};
