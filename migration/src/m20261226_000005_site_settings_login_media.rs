use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(SiteSettings::Table)
                    .add_column_if_not_exists(
                        ColumnDef::new(SiteSettings::StoreTagline)
                            .string_len(160)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(SiteSettings::AdminLoginHeadline)
                            .string_len(160)
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(SiteSettings::AdminLoginSubtext)
                            .text()
                            .null(),
                    )
                    .add_column_if_not_exists(
                        ColumnDef::new(SiteSettings::AdminLoginMedia)
                            .json_binary()
                            .null(),
                    )
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(SiteSettings::Table)
                    .drop_column(SiteSettings::AdminLoginMedia)
                    .drop_column(SiteSettings::AdminLoginSubtext)
                    .drop_column(SiteSettings::AdminLoginHeadline)
                    .drop_column(SiteSettings::StoreTagline)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum SiteSettings {
    Table,
    StoreTagline,
    AdminLoginHeadline,
    AdminLoginSubtext,
    AdminLoginMedia,
}
