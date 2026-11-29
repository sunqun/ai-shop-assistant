import "server-only";
import { createCartUseCases } from "@/lib/application/cart/use-cases";
import { cartRepository } from "@/lib/infrastructure/cart/cart-repository";

export const cartUseCases = createCartUseCases(cartRepository);
