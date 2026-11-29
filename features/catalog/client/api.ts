import { request, type RequestResult } from "@/lib/client/request";
import type { CatalogProduct, CatalogReview, ProductListFilter } from "@/contracts/catalog-domain";
import type { ProductsResponse, CategoriesResponse, ProductDetailResponse, ReviewPageResponse } from "@/contracts/catalog";
export function getProductsRequest(params: ProductListFilter & { pageSize?: number; cursor?: string } = {}): Promise<RequestResult<ProductsResponse>> {
  const search = new URLSearchParams();
  if(params.categoryId) search.set("categoryId", params.categoryId);
  if(params.keyword) search.set("keyword", params.keyword);
  if(params.sort) search.set("sort", params.sort);
  if(params.pageSize) search.set("pageSize", String(params.pageSize));
  if(params.cursor) search.set("cursor", params.cursor);
  const query=search.toString();
  return request<ProductsResponse>("/api/v1/products"+(query ? "?"+query : ""));
}
export function getCategoriesRequest() { return request<CategoriesResponse>("/api/v1/categories"); }
export function getStoreConfigRequest() { return request<{promotionRules?:Array<{id:string;label:string}>}>("/api/v1/store-config"); }
export function getProductDetailRequest(productId: string) {
  return request<ProductDetailResponse>("/api/v1/products/detail?productId="+encodeURIComponent(productId));
}
export async function getProductsByIdsRequest(ids: string[]): Promise<RequestResult<{products:CatalogProduct[]}>> {
  const unique=[...new Set(ids)], products:CatalogProduct[]=[];
  for(let offset=0;offset<unique.length;offset+=40) {
    const query=new URLSearchParams({ids:unique.slice(offset,offset+40).join(",")});
    const result=await request<ProductsResponse>("/api/v1/products?"+query);
    if(!result.success) return result;
    products.push(...result.data.products);
  }
  return {success:true,data:{products}};
}
export function getReviewSourceRequest(productId:string,reviewId:string) {
  const query=new URLSearchParams({productId,reviewId});
  return request<{review:CatalogReview}>("/api/v1/products/reviews?"+query);
}
export function getReviewPageRequest(productId:string,cursor?:string) {
  const query=new URLSearchParams({productId,pageSize:"20"});
  if(cursor) query.set("cursor",cursor);
  return request<ReviewPageResponse>("/api/v1/products/reviews?"+query);
}
