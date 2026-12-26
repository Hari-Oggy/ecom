pub use sea_orm_migration::prelude::*;

mod m20220101_000001_create_table;
mod m20261121_082527_create_tables;
mod m20261225_000001_create_ecommerce_schema;
mod m20261226_000001_admin_auth_security;
mod m20261226_000002_catalog_enhancements;
mod m20261226_000003_orders_payments_enhancements;
mod m20261226_000004_banners_customers_enhancements;
mod m20261226_000005_site_settings_login_media;
mod m20261226_000006_cart_order_variants;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20220101_000001_create_table::Migration),
            Box::new(m20261121_082527_create_tables::Migration),
            Box::new(m20261225_000001_create_ecommerce_schema::Migration),
            Box::new(m20261226_000001_admin_auth_security::Migration),
            Box::new(m20261226_000002_catalog_enhancements::Migration),
            Box::new(m20261226_000003_orders_payments_enhancements::Migration),
            Box::new(m20261226_000004_banners_customers_enhancements::Migration),
            Box::new(m20261226_000005_site_settings_login_media::Migration),
            Box::new(m20261226_000006_cart_order_variants::Migration),
        ]
    }
}
