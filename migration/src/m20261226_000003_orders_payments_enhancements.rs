use sea_orm_migration::{prelude::*, schema::*};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // 1. Add idempotency key to `orders` to prevent duplicate order creation from fast clicks / retries
        manager
            .alter_table(
                Table::alter()
                    .table(Orders::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(Orders::IdempotencyKey)
                            .string_len(128)
                            .null(),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_orders_idempotency_key_unique")
                    .table(Orders::Table)
                    .col(Orders::IdempotencyKey)
                    .unique()
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_orders_status_created")
                    .table(Orders::Table)
                    .col(Orders::OrderStatus)
                    .col(Orders::PaymentStatus)
                    .col(Orders::CreatedAt)
                    .to_owned(),
            )
            .await?;

        // 2. Extend `payments` for manual UPI/NEFT verification, proof uploads, and idempotency
        manager
            .alter_table(
                Table::alter()
                    .table(Payments::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(Payments::IdempotencyKey)
                            .string_len(128)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Payments::PaymentReference)
                            .string_len(128)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Payments::PaymentProofUrl)
                            .string_len(512)
                            .null(),
                    )
                    .add_column_if_not_exists(integer_null(Payments::VerifiedBy))
                    .add_column_if_not_exists(timestamp_with_time_zone_null(Payments::VerifiedAt))
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_payments_idempotency_key_unique")
                    .table(Payments::Table)
                    .col(Payments::IdempotencyKey)
                    .unique()
                    .to_owned(),
            )
            .await?;

        manager
            .create_foreign_key(
                ForeignKey::create()
                    .name("fk_payments_verified_by")
                    .from(Payments::Table, Payments::VerifiedBy)
                    .to(SuperAdmins::Table, SuperAdmins::Id)
                    .on_delete(ForeignKeyAction::SetNull)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_foreign_key(
                ForeignKey::drop()
                    .name("fk_payments_verified_by")
                    .table(Payments::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_payments_idempotency_key_unique")
                    .table(Payments::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Payments::Table)
                    .drop_column(Payments::VerifiedAt)
                    .drop_column(Payments::VerifiedBy)
                    .drop_column(Payments::PaymentProofUrl)
                    .drop_column(Payments::PaymentReference)
                    .drop_column(Payments::IdempotencyKey)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_orders_status_created")
                    .table(Orders::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_orders_idempotency_key_unique")
                    .table(Orders::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Orders::Table)
                    .drop_column(Orders::IdempotencyKey)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum Orders {
    Table,
    IdempotencyKey,
    OrderStatus,
    PaymentStatus,
    CreatedAt,
}

#[derive(DeriveIden)]
enum Payments {
    Table,
    IdempotencyKey,
    PaymentReference,
    PaymentProofUrl,
    VerifiedBy,
    VerifiedAt,
}

#[derive(DeriveIden)]
enum SuperAdmins {
    Table,
    Id,
}
