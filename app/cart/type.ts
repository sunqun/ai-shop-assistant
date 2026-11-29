import type { CatalogProduct } from "@/contracts/catalog-domain";
import type { CartQuote, UserCartItem } from "@/features/cart/client/actions";

export type { CatalogProduct, CartQuote, UserCartItem };

/** 商品信息查询接口返回结构 */
export type ProductsResponse = {
  products: CatalogProduct[];
};

/** 商品与购物车条目合并后的一行数据 */
export type CartLine = {
  item: UserCartItem;
  product: CatalogProduct;
};
