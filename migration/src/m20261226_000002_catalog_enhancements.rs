use sea_orm_migration::{prelude::*, schema::*};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // 1. Dynamic `fabric_types` registry table
        manager
            .create_table(
                Table::create()
                    .table(FabricTypes::Table)
                    .if_not_exists()
                    .col(pk_uuid(FabricTypes::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(
                        ColumnDef::new(FabricTypes::Name)
                            .string_len(80)
                            .not_null()
                            .unique_key(),
                    )
                    .col(
                        ColumnDef::new(FabricTypes::SkuPrefix)
                            .string_len(16)
                            .not_null()
                            .unique_key(),
                    )
                    .col(decimal_len_null(FabricTypes::DefaultWidthValue, 8, 2))
                    .col(
                        ColumnDef::new(FabricTypes::DefaultWidthUnit)
                            .string_len(16)
                            .null()
                            .default("in"),
                    )
                    .col(text_null(FabricTypes::GsmCareNote))
                    .col(boolean(FabricTypes::IsActive).default(true))
                    .col(
                        timestamp_with_time_zone(FabricTypes::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(FabricTypes::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .to_owned(),
            )
            .await?;

        // 2. Extend `products` with default L x W dimensions and soft-archive support
        manager
            .alter_table(
                Table::alter()
                    .table(Products::Table)
                    .add_column_if_not_exists(decimal_len_null(Products::DefaultLengthValue, 8, 2))
                    .add_column_if_not_exists(
                        ColumnDef::new(Products::DefaultLengthUnit)
                            .string_len(16)
                            .null()
                            .default("m"),
                    )
                    .add_column_if_not_exists(decimal_len_null(Products::DefaultWidthValue, 8, 2))
                    .add_column_if_not_exists(
                        ColumnDef::new(Products::DefaultWidthUnit)
                            .string_len(16)
                            .null()
                            .default("in"),
                    )
                    .add_column_if_not_exists(boolean(Products::IsActive).default(true))
                    .add_column_if_not_exists(timestamp_with_time_zone_null(Products::ArchivedAt))
                    .to_owned(),
            )
            .await?;

        // 3. Extend `product_variants` with structured L x W fields and timestamps
        manager
            .alter_table(
                Table::alter()
                    .table(ProductVariants::Table)
                    .add_column_if_not_exists(decimal_len_null(ProductVariants::LengthValue, 8, 2))
                    .add_column_if_not_exists(
                        ColumnDef::new(ProductVariants::LengthUnit)
                            .string_len(16)
                            .null()
                            .default("m"),
                    )
                    .add_column_if_not_exists(decimal_len_null(ProductVariants::WidthValue, 8, 2))
                    .add_column_if_not_exists(
                        ColumnDef::new(ProductVariants::WidthUnit)
                            .string_len(16)
                            .null()
                            .default("in"),
                    )
                    .add_column_if_not_exists(
                        timestamp_with_time_zone(ProductVariants::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .add_column_if_not_exists(
                        timestamp_with_time_zone(ProductVariants::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .to_owned(),
            )
            .await?;

        // Helpful indexes for paginated admin filters
        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_products_category_active")
                    .table(Products::Table)
                    .col(Products::CategoryId)
                    .col(Products::IsActive)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_product_variants_product_stock")
                    .table(ProductVariants::Table)
                    .col(ProductVariants::ProductId)
                    .col(ProductVariants::StockQuantity)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_product_variants_product_stock")
                    .table(ProductVariants::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_products_category_active")
                    .table(Products::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(ProductVariants::Table)
                    .drop_column(ProductVariants::UpdatedAt)
                    .drop_column(ProductVariants::CreatedAt)
                    .drop_column(ProductVariants::WidthUnit)
                    .drop_column(ProductVariants::WidthValue)
                    .drop_column(ProductVariants::LengthUnit)
                    .drop_column(ProductVariants::LengthValue)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Products::Table)
                    .drop_column(Products::ArchivedAt)
                    .drop_column(Products::IsActive)
                    .drop_column(Products::DefaultWidthUnit)
                    .drop_column(Products::DefaultWidthValue)
                    .drop_column(Products::DefaultLengthUnit)
                    .drop_column(Products::DefaultLengthValue)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_table(Table::drop().table(FabricTypes::Table).if_exists().to_owned())
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum FabricTypes {
    Table,
    Id,
    Name,
    SkuPrefix,
    DefaultWidthValue,
    DefaultWidthUnit,
    GsmCareNote,
    IsActive,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Products {
    Table,
    CategoryId,
    DefaultLengthValue,
    DefaultLengthUnit,
    DefaultWidthValue,
    DefaultWidthUnit,
    IsActive,
    ArchivedAt,
}

#[derive(DeriveIden)]
enum ProductVariants {
    Table,
    ProductId,
    StockQuantity,
    LengthValue,
    LengthUnit,
    WidthValue,
    WidthUnit,
    CreatedAt,
    UpdatedAt,
}
