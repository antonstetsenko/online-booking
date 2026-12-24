ALTER TABLE "received_webhooks" ADD COLUMN "admin_id" uuid;--> statement-breakpoint
UPDATE "received_webhooks" SET "admin_id" = ("payload"->'admin'->>'id')::uuid;--> statement-breakpoint
ALTER TABLE "received_webhooks" ALTER COLUMN "admin_id" SET NOT NULL;
