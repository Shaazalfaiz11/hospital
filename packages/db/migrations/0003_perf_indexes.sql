-- Targeted composite & partial indexes for hot dashboard, POS, storefront & category queries
CREATE INDEX IF NOT EXISTS stock_branch_sellable_expiry
  ON stock (tenant_id, branch_id, expiry_date)
  WHERE qty_sellable > 0;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS stock_medicine_branch_expiry
  ON stock (medicine_id, branch_id, expiry_date)
  WHERE qty_sellable > 0;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS online_orders_open_queue
  ON online_orders (tenant_id, branch_id, created_at DESC)
  WHERE status IN ('NEW', 'ACCEPTED', 'READY', 'OUT_FOR_DELIVERY');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bill_scans_pending
  ON bill_scans (tenant_id, branch_id, status)
  WHERE status IN ('QUEUED', 'READING', 'NEEDS_REVIEW');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS medicines_category_active
  ON medicines (tenant_id, lower(trim(coalesce(category, ''))))
  WHERE is_active;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sales_branch_final_date
  ON sales (tenant_id, branch_id, bill_date DESC)
  WHERE status = 'FINAL';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS licences_tenant_branch
  ON licences (tenant_id, branch_id, form_type);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pharmacists_tenant_branch_active
  ON pharmacists (tenant_id, branch_id)
  WHERE is_appointed;
