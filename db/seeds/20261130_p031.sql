-- Apply separately after reviewing the target database and existing P031 data.
-- Existing products and inventory are preserved. Never use this seed to reset a sale.
START TRANSACTION;

INSERT INTO categories (category_id, name, tone, sort_order)
SELECT 'limited-events', '限量活動', 'media', 6
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE category_id = 'limited-events');

INSERT INTO products
  (product_id, name, brand, category_id, description, price, currency, margin_rate, recommendation_score, specs)
SELECT 'P031', '雙 11 限量福袋', 'Agent-Ready 商店', 'limited-events',
  '雙 11 限定！隨機 3–5 件人氣商品，總價值 NT$2,000 以上。限量 100 組，每人限購 1 組。',
  888.00, 'TWD', 0.1800, 90.00,
  JSON_OBJECT('內容物', '隨機 3–5 件商品', '總價值', 'NT$2,000 以上', '數量', '限量 100 組', '限購', '每人 1 組', '開賣時間', '2026-11-11 20:00', '調試規則', '預約成功後 60 秒自動嘗試購買')
WHERE NOT EXISTS (SELECT 1 FROM products WHERE product_id = 'P031');

INSERT INTO inventory_skus (sku_id, product_id, on_hand, reserved)
SELECT 'P031', 'P031', 100, 0
WHERE NOT EXISTS (SELECT 1 FROM inventory_skus WHERE product_id = 'P031' OR sku_id = 'P031');

COMMIT;
