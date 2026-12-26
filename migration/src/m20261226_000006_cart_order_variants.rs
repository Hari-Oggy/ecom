use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        // 1. Add nullable variant_id to cart_items so shoppers can pick exact cloth colour & cut-length
        manager
            .alter_table(
                Table::alter()
                    .table(CartItems::Table)
                    .add_column_if_not_exists(ColumnDef::new(CartItems::VariantId).uuid().null())
                    .to_owned(),
            )
            .await?;

        db.execute_unprepared(
            r#"
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'fk_cart_items_variant_id'
                ) THEN
                    ALTER TABLE cart_items
                        ADD CONSTRAINT fk_cart_items_variant_id
                        FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL;
                END IF;
            END $$;
            "#,
        )
        .await?;

        // Replace (cart_id, product_id) unique index with COALESCE expression index so two colours of the same cloth can sit in one cart
        db.execute_unprepared("DROP INDEX IF EXISTS idx_cart_items_unique;")
            .await?;
        db.execute_unprepared(
            r#"
            CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_cart_product_variant_unique
                ON cart_items (cart_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));
            "#,
        )
        .await?;

        // 2. Add variant snapshot columns to order_items for immutable order history
        manager
            .alter_table(
                Table::alter()
                    .table(OrderItems::Table)
                    .add_column_if_not_exists(ColumnDef::new(OrderItems::VariantId).uuid().null())
                    .add_column_if_not_exists(
                        ColumnDef::new(OrderItems::VariantLabelSnapshot)
                            .string_len(160)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(OrderItems::ColorHexSnapshot)
                            .string_len(32)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(OrderItems::SkuSnapshot)
                            .string_len(80)
                            .null(),
                    )
                    .to_owned(),
            )
            .await?;

        db.execute_unprepared(
            r#"
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_items_variant_id'
                ) THEN
                    ALTER TABLE order_items
                        ADD CONSTRAINT fk_order_items_variant_id
                        FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL;
                END IF;
            END $$;
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared("ALTER TABLE order_items DROP CONSTRAINT IF EXISTS fk_order_items_variant_id;")
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(OrderItems::Table)
                    .drop_column(OrderItems::SkuSnapshot)
                    .drop_column(OrderItems::ColorHexSnapshot)
                    .drop_column(OrderItems::VariantLabelSnapshot)
                    .drop_column(OrderItems::VariantId)
                    .to_owned(),
            )
            .await?;

        db.execute_unprepared("DROP INDEX IF EXISTS idx_cart_items_cart_product_variant_unique;")
            .await?;
        db.execute_unprepared(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique ON cart_items (cart_id, product_id);",
        )
        .await?;
        db.execute_unprepared("ALTER TABLE cart_items DROP CONSTRAINT IF EXISTS fk_cart_items_variant_id;")
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(CartItems::Table)
                    .drop_column(CartItems::VariantId)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum CartItems {
    Table,
    VariantId,
}

#[derive(DeriveIden)]
enum OrderItems {
    Table,
    VariantId,
    VariantLabelSnapshot,
    ColorHexSnapshot,
    SkuSnapshot,
}
