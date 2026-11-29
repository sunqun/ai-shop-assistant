/** 从服务端候选列表中按既定目录顺序选择第一个有库存商品。 */
export function selectTopInStockProduct<T extends { stock: number }>(products: T[]): T | undefined {
  return products.find((product) => product.stock > 0);
}
