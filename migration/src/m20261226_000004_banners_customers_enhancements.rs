use sea_orm_migration::{prelude::*, schema::*};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // 1. Extend `banners` to support permanent & scheduled time-based campaigns
        //    with separate desktop & mobile image/video + video poster thumbnails.
        manager
            .alter_table(
                Table::alter()
                    .table(Banners::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::MediaType)
                            .string_len(16)
                            .not_null()
                            .default("image"),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::ThumbnailUrl)
                            .string_len(512)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::MobileImageVideo)
                            .string_len(512)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::MobileMediaType)
                            .string_len(16)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::MobileThumbnailUrl)
                            .string_len(512)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::RedirectUrl)
                            .string_len(512)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::CtaLabel)
                            .string_len(80)
                            .null(),
                    )
                    .add_column_if_not_exists(timestamp_with_time_zone_null(Banners::StartDate))
                    .add_column_if_not_exists(timestamp_with_time_zone_null(Banners::EndDate))
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::DisplayOrder)
                            .integer()
                            .not_null()
                            .default(0),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(Banners::IsActive)
                            .boolean()
                            .not_null()
                            .default(true),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_banners_active_order_schedule")
                    .table(Banners::Table)
                    .col(Banners::IsActive)
                    .col(Banners::DisplayOrder)
                    .col(Banners::StartDate)
                    .col(Banners::EndDate)
                    .to_owned(),
            )
            .await?;

        // 2. Extend `users` for safe soft-deactivation when customers have order history
        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(Users::IsActive)
                            .boolean()
                            .not_null()
                            .default(true),
                    )
                    .add_column_if_not_exists(timestamp_with_time_zone_null(Users::DeactivatedAt))
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_users_role_active_created")
                    .table(Users::Table)
                    .col(Users::Role)
                    .col(Users::IsActive)
                    .col(Users::CreatedAt)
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
                    .name("idx_users_role_active_created")
                    .table(Users::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .drop_column(Users::DeactivatedAt)
                    .drop_column(Users::IsActive)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_banners_active_order_schedule")
                    .table(Banners::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Banners::Table)
                    .drop_column(Banners::IsActive)
                    .drop_column(Banners::DisplayOrder)
                    .drop_column(Banners::EndDate)
                    .drop_column(Banners::StartDate)
                    .drop_column(Banners::CtaLabel)
                    .drop_column(Banners::RedirectUrl)
                    .drop_column(Banners::MobileThumbnailUrl)
                    .drop_column(Banners::MobileMediaType)
                    .drop_column(Banners::MobileImageVideo)
                    .drop_column(Banners::ThumbnailUrl)
                    .drop_column(Banners::MediaType)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum Banners {
    Table,
    MediaType,
    ThumbnailUrl,
    MobileImageVideo,
    MobileMediaType,
    MobileThumbnailUrl,
    RedirectUrl,
    CtaLabel,
    StartDate,
    EndDate,
    DisplayOrder,
    IsActive,
}

#[derive(DeriveIden)]
enum Users {
    Table,
    Role,
    IsActive,
    DeactivatedAt,
    CreatedAt,
}
