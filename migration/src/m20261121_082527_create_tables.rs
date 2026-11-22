use sea_orm_migration::{prelude::*, schema::*};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // Create 'seo_metadata' table
        manager
            .create_table(
                Table::create()
                    .table(SeoMetadata::Table)
                    .if_not_exists()
                    .col(pk_uuid(SeoMetadata::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(string_uniq(SeoMetadata::PagePath))
                    .col(string(SeoMetadata::EntityType))
                    .col(uuid_null(SeoMetadata::EntityId))
                    .col(string_null(SeoMetadata::MetaTitle))
                    .col(text_null(SeoMetadata::MetaDescription))
                    .col(string_null(SeoMetadata::CanonicalUrl))
                    .col(
                        string_null(SeoMetadata::Robots)
                            .default(Expr::cust("'index, follow'")),
                    )
                    .col(string_null(SeoMetadata::OgTitle))
                    .col(text_null(SeoMetadata::OgDescription))
                    .col(string_null(SeoMetadata::OgImageUrl))
                    .col(
                        string_null(SeoMetadata::OgType)
                            .default(Expr::cust("'website'")),
                    )
                    .col(
                        string_null(SeoMetadata::TwitterCard)
                            .default(Expr::cust("'summary_large_image'")),
                    )
                    .col(json_binary_null(SeoMetadata::StructuredData))
                    .col(
                        timestamp_with_time_zone(SeoMetadata::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(SeoMetadata::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .to_owned(),
            )
            .await?;

        // Create index for fast lookups on (entity_type, entity_id)
        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_seo_metadata_entity")
                    .table(SeoMetadata::Table)
                    .col(SeoMetadata::EntityType)
                    .col(SeoMetadata::EntityId)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(SeoMetadata::Table).to_owned())
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
pub enum SeoMetadata {
    Table,
    Id,
    PagePath,
    EntityType,
    EntityId,
    MetaTitle,
    MetaDescription,
    CanonicalUrl,
    Robots,
    OgTitle,
    OgDescription,
    OgImageUrl,
    OgType,
    TwitterCard,
    StructuredData,
    CreatedAt,
    UpdatedAt,
}
