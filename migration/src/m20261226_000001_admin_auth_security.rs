use sea_orm_migration::{prelude::*, schema::*};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // 1. Extend `otp_verifications` with HMAC-SHA256 hash fields for secure OTP + reset flow
        manager
            .alter_table(
                Table::alter()
                    .table(OtpVerifications::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(OtpVerifications::OtpHash)
                            .string_len(128)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(OtpVerifications::ResetTokenHash)
                            .string_len(128)
                            .null(),
                    )
                    .add_column_if_not_exists(timestamp_with_time_zone_null(
                        OtpVerifications::UsedAt,
                    ))
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_otp_verifications_email_purpose_created")
                    .table(OtpVerifications::Table)
                    .col(OtpVerifications::Email)
                    .col(OtpVerifications::Purpose)
                    .col(OtpVerifications::CreatedAt)
                    .to_owned(),
            )
            .await?;

        // 2. Extend `super_admins` for Google OAuth linking and login audit metadata
        manager
            .alter_table(
                Table::alter()
                    .table(SuperAdmins::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(SuperAdmins::GoogleId)
                            .string_len(255)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(SuperAdmins::AvatarUrl)
                            .string_len(512)
                            .null(),
                    )
                    .add_column_if_not_exists(timestamp_with_time_zone_null(
                        SuperAdmins::LastLoginAt,
                    ))
                    .add_column_if_not_exists(
                        ColumnDef::new(SuperAdmins::SessionVersion)
                            .integer()
                            .not_null()
                            .default(1),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_super_admins_google_id_unique")
                    .table(SuperAdmins::Table)
                    .col(SuperAdmins::GoogleId)
                    .unique()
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
                    .name("idx_super_admins_google_id_unique")
                    .table(SuperAdmins::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(SuperAdmins::Table)
                    .drop_column(SuperAdmins::SessionVersion)
                    .drop_column(SuperAdmins::LastLoginAt)
                    .drop_column(SuperAdmins::AvatarUrl)
                    .drop_column(SuperAdmins::GoogleId)
                    .to_owned(),
            )
            .await?;

        manager
            .drop_index(
                Index::drop()
                    .if_exists()
                    .name("idx_otp_verifications_email_purpose_created")
                    .table(OtpVerifications::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(OtpVerifications::Table)
                    .drop_column(OtpVerifications::UsedAt)
                    .drop_column(OtpVerifications::ResetTokenHash)
                    .drop_column(OtpVerifications::OtpHash)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum OtpVerifications {
    Table,
    Email,
    Purpose,
    CreatedAt,
    OtpHash,
    ResetTokenHash,
    UsedAt,
}

#[derive(DeriveIden)]
enum SuperAdmins {
    Table,
    GoogleId,
    AvatarUrl,
    LastLoginAt,
    SessionVersion,
}
