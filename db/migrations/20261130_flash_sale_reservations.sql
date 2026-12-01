-- Requires the existing users, products, shopping_tasks, carts, quotes and order schema.
-- Apply only after checking the target schema and migration history. No inventory is changed here.
CREATE TABLE IF NOT EXISTS flash_sale_reservations (
  reservation_id CHAR(36) NOT NULL PRIMARY KEY,
  userid CHAR(36) NOT NULL,
  shopping_task_id CHAR(36) NOT NULL,
  request_key CHAR(36) NOT NULL,
  product_id VARCHAR(100) NOT NULL,
  product_name VARCHAR(191) NOT NULL,
  execute_at DATETIME(3) NOT NULL,
  status VARCHAR(24) NOT NULL,
  price_json JSON NOT NULL,
  operation_token CHAR(36) NULL,
  operation_started_at DATETIME(3) NULL,
  order_group_id CHAR(36) NULL,
  error_code VARCHAR(64) NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  active_user CHAR(36) GENERATED ALWAYS AS (
    CASE WHEN status IN ('scheduled', 'processing', 'ordered') THEN userid ELSE NULL END
  ) STORED,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_flash_sale_request (userid, request_key),
  UNIQUE KEY uq_flash_sale_active (product_id, active_user),
  UNIQUE KEY uq_flash_sale_task (shopping_task_id),
  INDEX idx_flash_sale_due (status, execute_at, reservation_id),
  INDEX idx_flash_sale_recovery (status, operation_started_at),
  INDEX idx_flash_sale_user (userid, created_at),
  CONSTRAINT chk_flash_sale_status CHECK (status IN ('scheduled', 'processing', 'ordered', 'canceled', 'sold_out', 'price_changed', 'failed')),
  CONSTRAINT fk_flash_sale_user FOREIGN KEY (userid) REFERENCES users (userid),
  CONSTRAINT fk_flash_sale_task FOREIGN KEY (shopping_task_id) REFERENCES shopping_tasks (task_id),
  CONSTRAINT fk_flash_sale_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_flash_sale_order FOREIGN KEY (order_group_id) REFERENCES order_groups (order_group_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flash_sale_purchases (
  product_id VARCHAR(100) NOT NULL,
  sale_slot SMALLINT UNSIGNED NOT NULL,
  userid CHAR(36) NOT NULL,
  reservation_id CHAR(36) NOT NULL,
  order_group_id CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (product_id, userid),
  UNIQUE KEY uq_flash_sale_slot (product_id, sale_slot),
  UNIQUE KEY uq_flash_sale_purchase_reservation (reservation_id),
  UNIQUE KEY uq_flash_sale_purchase_order (order_group_id),
  CONSTRAINT chk_flash_sale_slot CHECK (sale_slot BETWEEN 1 AND 100),
  CONSTRAINT fk_flash_purchase_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_flash_purchase_user FOREIGN KEY (userid) REFERENCES users (userid),
  CONSTRAINT fk_flash_purchase_reservation FOREIGN KEY (reservation_id) REFERENCES flash_sale_reservations (reservation_id),
  CONSTRAINT fk_flash_purchase_order FOREIGN KEY (order_group_id) REFERENCES order_groups (order_group_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
