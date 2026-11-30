import "server-only";
import { createInventoryExpiryUseCase } from "@/lib/application/inventory/expire-reservations";
import { commerceDependencies } from "./commerce-dependencies";
export const expireInventoryReservations = createInventoryExpiryUseCase(commerceDependencies);
