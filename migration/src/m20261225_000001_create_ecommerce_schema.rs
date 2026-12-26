use sea_orm_migration::{prelude::*, schema::*};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // 1. Extend existing `users` table with `gender` and `role`
        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .add_column_if_not_exists(string_null(Users::Gender))
                    .add_column_if_not_exists(string(Users::Role).default("customer"))
                    .to_owned(),
            )
            .await?;

        // 2. Extend existing `super_admins` table with `phone`
        manager
            .alter_table(
                Table::alter()
                    .table(SuperAdmins::Table)
                    .add_column_if_not_exists(string_null(SuperAdmins::Phone))
                    .to_owned(),
            )
            .await?;

        // 3. `user_addresses`
        manager
            .create_table(
                Table::create()
                    .table(UserAddresses::Table)
                    .if_not_exists()
                    .col(pk_uuid(UserAddresses::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(UserAddresses::UserId))
                    .col(string(UserAddresses::AddressLine1))
                    .col(string_null(UserAddresses::AddressLine2))
                    .col(string(UserAddresses::City))
                    .col(string(UserAddresses::State))
                    .col(string(UserAddresses::Pincode))
                    .col(boolean(UserAddresses::IsDefault).default(false))
                    .col(
                        timestamp_with_time_zone(UserAddresses::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(UserAddresses::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_user_addresses_user_id")
                            .from(UserAddresses::Table, UserAddresses::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 4. `otp_verifications`
        manager
            .create_table(
                Table::create()
                    .table(OtpVerifications::Table)
                    .if_not_exists()
                    .col(pk_uuid(OtpVerifications::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid_null(OtpVerifications::UserId))
                    .col(integer_null(OtpVerifications::AdminId))
                    .col(string(OtpVerifications::Email))
                    .col(string(OtpVerifications::Purpose))
                    .col(timestamp_with_time_zone(OtpVerifications::ExpiresAt))
                    .col(integer(OtpVerifications::Attempts).default(0))
                    .col(integer(OtpVerifications::MaxAttempts).default(3))
                    .col(timestamp_with_time_zone_null(OtpVerifications::VerifiedAt))
                    .col(
                        timestamp_with_time_zone(OtpVerifications::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_otp_verifications_user_id")
                            .from(OtpVerifications::Table, OtpVerifications::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_otp_verifications_admin_id")
                            .from(OtpVerifications::Table, OtpVerifications::AdminId)
                            .to(SuperAdmins::Table, SuperAdmins::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 5. `product_categories`
        manager
            .create_table(
                Table::create()
                    .table(ProductCategories::Table)
                    .if_not_exists()
                    .col(pk_uuid(ProductCategories::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(string_null(ProductCategories::Title))
                    .col(string_null(ProductCategories::Subtitle))
                    .col(string_uniq(ProductCategories::Slug))
                    .col(boolean(ProductCategories::IsActive).default(true))
                    .col(string_null(ProductCategories::ImageVideo))
                    .col(string(ProductCategories::DisplayType).default("permanent"))
                    .col(
                        timestamp_with_time_zone(ProductCategories::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(ProductCategories::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .to_owned(),
            )
            .await?;

        // 6. `products`
        manager
            .create_table(
                Table::create()
                    .table(Products::Table)
                    .if_not_exists()
                    .col(pk_uuid(Products::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid_null(Products::CategoryId))
                    .col(string(Products::PdName))
                    .col(string_uniq(Products::Slug))
                    .col(string(Products::PdImage))
                    .col(string_null(Products::FabricType))
                    .col(text_null(Products::ProductDetail))
                    .col(decimal_len(Products::Mrp, 10, 2))
                    .col(decimal_len(Products::SalePrice, 10, 2))
                    .col(
                        timestamp_with_time_zone(Products::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Products::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_products_category_id")
                            .from(Products::Table, Products::CategoryId)
                            .to(ProductCategories::Table, ProductCategories::Id)
                            .on_delete(ForeignKeyAction::SetNull),
                    )
                    .to_owned(),
            )
            .await?;

        // 7. `product_media`
        manager
            .create_table(
                Table::create()
                    .table(ProductMedia::Table)
                    .if_not_exists()
                    .col(pk_uuid(ProductMedia::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(ProductMedia::ProductId))
                    .col(string(ProductMedia::MediaType))
                    .col(string(ProductMedia::Url))
                    .col(string_null(ProductMedia::ThumbnailUrl))
                    .col(integer(ProductMedia::DisplayOrder).default(0))
                    .col(
                        timestamp_with_time_zone(ProductMedia::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(ProductMedia::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_product_media_product_id")
                            .from(ProductMedia::Table, ProductMedia::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 8. `product_variants`
        manager
            .create_table(
                Table::create()
                    .table(ProductVariants::Table)
                    .if_not_exists()
                    .col(pk_uuid(ProductVariants::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(ProductVariants::ProductId))
                    .col(string_null(ProductVariants::ColorName))
                    .col(string_null(ProductVariants::ColorHex))
                    .col(string_null(ProductVariants::CutLengthLabel))
                    .col(string_uniq(ProductVariants::Sku))
                    .col(decimal_len_null(ProductVariants::PriceOverride, 10, 2))
                    .col(integer(ProductVariants::StockQuantity).default(0))
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_product_variants_product_id")
                            .from(ProductVariants::Table, ProductVariants::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 9. `wishlists`
        manager
            .create_table(
                Table::create()
                    .table(Wishlists::Table)
                    .if_not_exists()
                    .col(pk_uuid(Wishlists::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(Wishlists::UserId))
                    .col(string(Wishlists::Name))
                    .col(
                        timestamp_with_time_zone(Wishlists::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Wishlists::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_wishlists_user_id")
                            .from(Wishlists::Table, Wishlists::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 10. `wishlist_items`
        manager
            .create_table(
                Table::create()
                    .table(WishlistItems::Table)
                    .if_not_exists()
                    .col(pk_uuid(WishlistItems::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(WishlistItems::WishlistId))
                    .col(uuid(WishlistItems::ProductId))
                    .col(
                        timestamp_with_time_zone(WishlistItems::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_wishlist_items_wishlist_id")
                            .from(WishlistItems::Table, WishlistItems::WishlistId)
                            .to(Wishlists::Table, Wishlists::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_wishlist_items_product_id")
                            .from(WishlistItems::Table, WishlistItems::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_wishlist_items_unique")
                    .table(WishlistItems::Table)
                    .col(WishlistItems::WishlistId)
                    .col(WishlistItems::ProductId)
                    .unique()
                    .to_owned(),
            )
            .await?;

        // 11. `carts`
        manager
            .create_table(
                Table::create()
                    .table(Carts::Table)
                    .if_not_exists()
                    .col(pk_uuid(Carts::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid_uniq(Carts::UserId))
                    .col(
                        timestamp_with_time_zone(Carts::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Carts::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_carts_user_id")
                            .from(Carts::Table, Carts::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 12. `cart_items`
        manager
            .create_table(
                Table::create()
                    .table(CartItems::Table)
                    .if_not_exists()
                    .col(pk_uuid(CartItems::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(CartItems::CartId))
                    .col(uuid(CartItems::ProductId))
                    .col(integer(CartItems::Quantity).default(1))
                    .col(decimal_len(CartItems::UnitPriceAtAdd, 10, 2))
                    .col(
                        timestamp_with_time_zone(CartItems::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(CartItems::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_cart_items_cart_id")
                            .from(CartItems::Table, CartItems::CartId)
                            .to(Carts::Table, Carts::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_cart_items_product_id")
                            .from(CartItems::Table, CartItems::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .if_not_exists()
                    .name("idx_cart_items_unique")
                    .table(CartItems::Table)
                    .col(CartItems::CartId)
                    .col(CartItems::ProductId)
                    .unique()
                    .to_owned(),
            )
            .await?;

        // 13. `orders`
        manager
            .create_table(
                Table::create()
                    .table(Orders::Table)
                    .if_not_exists()
                    .col(pk_uuid(Orders::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(string_uniq(Orders::OrderNumber))
                    .col(uuid(Orders::UserId))
                    .col(string(Orders::OrderStatus).default("PENDING"))
                    .col(string(Orders::PaymentStatus).default("PENDING"))
                    .col(decimal_len(Orders::Subtotal, 10, 2))
                    .col(decimal_len(Orders::ShippingFee, 10, 2).default(0))
                    .col(decimal_len(Orders::DiscountAmount, 10, 2).default(0))
                    .col(decimal_len(Orders::TotalAmount, 10, 2))
                    .col(json_binary(Orders::ShippingAddress))
                    .col(string_null(Orders::CourierName))
                    .col(string_null(Orders::TrackingNumber))
                    .col(string_null(Orders::TrackingUrl))
                    .col(text_null(Orders::CustomerNotes))
                    .col(timestamp_with_time_zone_null(Orders::ShippedAt))
                    .col(timestamp_with_time_zone_null(Orders::DeliveredAt))
                    .col(
                        timestamp_with_time_zone(Orders::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Orders::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_orders_user_id")
                            .from(Orders::Table, Orders::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Restrict),
                    )
                    .to_owned(),
            )
            .await?;

        // 14. `order_items`
        manager
            .create_table(
                Table::create()
                    .table(OrderItems::Table)
                    .if_not_exists()
                    .col(pk_uuid(OrderItems::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(OrderItems::OrderId))
                    .col(uuid(OrderItems::ProductId))
                    .col(string(OrderItems::ProductNameSnapshot))
                    .col(string_null(OrderItems::ProductImageSnapshot))
                    .col(integer(OrderItems::Quantity))
                    .col(decimal_len(OrderItems::UnitPrice, 10, 2))
                    .col(decimal_len(OrderItems::TotalPrice, 10, 2))
                    .col(
                        timestamp_with_time_zone(OrderItems::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_order_items_order_id")
                            .from(OrderItems::Table, OrderItems::OrderId)
                            .to(Orders::Table, Orders::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_order_items_product_id")
                            .from(OrderItems::Table, OrderItems::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::Restrict),
                    )
                    .to_owned(),
            )
            .await?;

        // 15. `payments` (merged from Miro ERD card + detailed Table view)
        manager
            .create_table(
                Table::create()
                    .table(Payments::Table)
                    .if_not_exists()
                    .col(pk_uuid(Payments::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(Payments::OrderId))
                    .col(uuid(Payments::UserId))
                    .col(string(Payments::Gateway))
                    .col(string_null(Payments::GatewayOrderId).unique_key())
                    .col(string_null(Payments::GatewayPaymentId).unique_key())
                    .col(string_null(Payments::GatewaySignature))
                    .col(string(Payments::PaymentMethod))
                    .col(decimal_len(Payments::Amount, 10, 2))
                    .col(string(Payments::Currency).default("INR"))
                    .col(string(Payments::Status).default("CREATED"))
                    .col(text_null(Payments::FailureReason))
                    .col(json_binary_null(Payments::RawWebhookPayload))
                    .col(timestamp_with_time_zone_null(Payments::PaidAt))
                    .col(
                        timestamp_with_time_zone(Payments::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Payments::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_payments_order_id")
                            .from(Payments::Table, Payments::OrderId)
                            .to(Orders::Table, Orders::Id)
                            .on_delete(ForeignKeyAction::Restrict),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_payments_user_id")
                            .from(Payments::Table, Payments::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Restrict),
                    )
                    .to_owned(),
            )
            .await?;

        // 16. `reviews`
        manager
            .create_table(
                Table::create()
                    .table(Reviews::Table)
                    .if_not_exists()
                    .col(pk_uuid(Reviews::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid(Reviews::ProductId))
                    .col(uuid(Reviews::UserId))
                    .col(uuid_null(Reviews::OrderId))
                    .col(integer(Reviews::Rating))
                    .col(text_null(Reviews::Comment))
                    .col(boolean(Reviews::IsVerifiedPurchase).default(false))
                    .col(boolean(Reviews::IsApproved).default(false))
                    .col(
                        timestamp_with_time_zone(Reviews::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Reviews::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_reviews_product_id")
                            .from(Reviews::Table, Reviews::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_reviews_user_id")
                            .from(Reviews::Table, Reviews::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_reviews_order_id")
                            .from(Reviews::Table, Reviews::OrderId)
                            .to(Orders::Table, Orders::Id)
                            .on_delete(ForeignKeyAction::SetNull),
                    )
                    .to_owned(),
            )
            .await?;

        // 17. `notifications`
        manager
            .create_table(
                Table::create()
                    .table(Notifications::Table)
                    .if_not_exists()
                    .col(pk_uuid(Notifications::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid_null(Notifications::UserId))
                    .col(integer_null(Notifications::AdminId))
                    .col(string(Notifications::NotificationType))
                    .col(string(Notifications::Title))
                    .col(text_null(Notifications::Message))
                    .col(uuid_null(Notifications::ReferenceId))
                    .col(boolean(Notifications::IsRead).default(false))
                    .col(timestamp_with_time_zone_null(Notifications::ReadAt))
                    .col(
                        timestamp_with_time_zone(Notifications::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_notifications_user_id")
                            .from(Notifications::Table, Notifications::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_notifications_admin_id")
                            .from(Notifications::Table, Notifications::AdminId)
                            .to(SuperAdmins::Table, SuperAdmins::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // 18. `enquiries`
        manager
            .create_table(
                Table::create()
                    .table(Enquiries::Table)
                    .if_not_exists()
                    .col(pk_uuid(Enquiries::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(uuid_null(Enquiries::UserId))
                    .col(uuid_null(Enquiries::ProductId))
                    .col(string(Enquiries::EnquiryType))
                    .col(string(Enquiries::Name))
                    .col(string(Enquiries::Email))
                    .col(string_null(Enquiries::Phone))
                    .col(string(Enquiries::Subject))
                    .col(text(Enquiries::Message))
                    .col(string(Enquiries::Status).default("OPEN"))
                    .col(text_null(Enquiries::AdminReply))
                    .col(integer_null(Enquiries::RepliedBy))
                    .col(timestamp_with_time_zone_null(Enquiries::RepliedAt))
                    .col(
                        timestamp_with_time_zone(Enquiries::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Enquiries::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_enquiries_user_id")
                            .from(Enquiries::Table, Enquiries::UserId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::SetNull),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_enquiries_product_id")
                            .from(Enquiries::Table, Enquiries::ProductId)
                            .to(Products::Table, Products::Id)
                            .on_delete(ForeignKeyAction::SetNull),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_enquiries_replied_by")
                            .from(Enquiries::Table, Enquiries::RepliedBy)
                            .to(SuperAdmins::Table, SuperAdmins::Id)
                            .on_delete(ForeignKeyAction::SetNull),
                    )
                    .to_owned(),
            )
            .await?;

        // 19. `banners`
        manager
            .create_table(
                Table::create()
                    .table(Banners::Table)
                    .if_not_exists()
                    .col(pk_uuid(Banners::Id).default(Expr::cust("gen_random_uuid()")))
                    .col(string_null(Banners::Title))
                    .col(string_null(Banners::Subtitle))
                    .col(string(Banners::ImageVideo))
                    .col(string(Banners::DisplayType).default("permanent"))
                    .col(
                        timestamp_with_time_zone(Banners::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(Banners::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .to_owned(),
            )
            .await?;

        // 20. `site_settings`
        manager
            .create_table(
                Table::create()
                    .table(SiteSettings::Table)
                    .if_not_exists()
                    .col(pk_auto(SiteSettings::Id))
                    .col(string(SiteSettings::SiteName))
                    .col(string_null(SiteSettings::LogoUrl))
                    .col(string_null(SiteSettings::FaviconUrl))
                    .col(string_null(SiteSettings::SupportEmail))
                    .col(string_null(SiteSettings::SupportPhone))
                    .col(text_null(SiteSettings::PrivacyPolicy))
                    .col(text_null(SiteSettings::TermsCondition))
                    .col(text_null(SiteSettings::ReturnRefundPolicy))
                    .col(boolean(SiteSettings::UnderMaintenance).default(false))
                    .col(text_null(SiteSettings::MaintenanceMessage))
                    .col(json_binary_null(SiteSettings::SocialLinks))
                    .col(integer_null(SiteSettings::UpdatedBy))
                    .col(
                        timestamp_with_time_zone(SiteSettings::CreatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        timestamp_with_time_zone(SiteSettings::UpdatedAt)
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_site_settings_updated_by")
                            .from(SiteSettings::Table, SiteSettings::UpdatedBy)
                            .to(SuperAdmins::Table, SuperAdmins::Id)
                            .on_delete(ForeignKeyAction::SetNull),
                    )
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        for table in [
            Table::drop().table(SiteSettings::Table).if_exists().to_owned(),
            Table::drop().table(Banners::Table).if_exists().to_owned(),
            Table::drop().table(Enquiries::Table).if_exists().to_owned(),
            Table::drop().table(Notifications::Table).if_exists().to_owned(),
            Table::drop().table(Reviews::Table).if_exists().to_owned(),
            Table::drop().table(Payments::Table).if_exists().to_owned(),
            Table::drop().table(OrderItems::Table).if_exists().to_owned(),
            Table::drop().table(Orders::Table).if_exists().to_owned(),
            Table::drop().table(CartItems::Table).if_exists().to_owned(),
            Table::drop().table(Carts::Table).if_exists().to_owned(),
            Table::drop().table(WishlistItems::Table).if_exists().to_owned(),
            Table::drop().table(Wishlists::Table).if_exists().to_owned(),
            Table::drop().table(ProductVariants::Table).if_exists().to_owned(),
            Table::drop().table(ProductMedia::Table).if_exists().to_owned(),
            Table::drop().table(Products::Table).if_exists().to_owned(),
            Table::drop().table(ProductCategories::Table).if_exists().to_owned(),
            Table::drop().table(OtpVerifications::Table).if_exists().to_owned(),
            Table::drop().table(UserAddresses::Table).if_exists().to_owned(),
        ] {
            manager.drop_table(table).await?;
        }

        manager
            .alter_table(
                Table::alter()
                    .table(SuperAdmins::Table)
                    .drop_column(SuperAdmins::Phone)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .drop_column(Users::Gender)
                    .drop_column(Users::Role)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }
}

#[derive(DeriveIden)]
enum Users {
    Table,
    Id,
    Gender,
    Role,
}

#[derive(DeriveIden)]
enum SuperAdmins {
    Table,
    Id,
    Phone,
}

#[derive(DeriveIden)]
enum UserAddresses {
    Table,
    Id,
    UserId,
    AddressLine1,
    AddressLine2,
    City,
    State,
    Pincode,
    IsDefault,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum OtpVerifications {
    Table,
    Id,
    UserId,
    AdminId,
    Email,
    Purpose,
    ExpiresAt,
    Attempts,
    MaxAttempts,
    VerifiedAt,
    CreatedAt,
}

#[derive(DeriveIden)]
enum ProductCategories {
    Table,
    Id,
    Title,
    Subtitle,
    Slug,
    IsActive,
    ImageVideo,
    DisplayType,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Products {
    Table,
    Id,
    CategoryId,
    PdName,
    Slug,
    PdImage,
    FabricType,
    ProductDetail,
    Mrp,
    SalePrice,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum ProductMedia {
    Table,
    Id,
    ProductId,
    MediaType,
    Url,
    ThumbnailUrl,
    DisplayOrder,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum ProductVariants {
    Table,
    Id,
    ProductId,
    ColorName,
    ColorHex,
    CutLengthLabel,
    Sku,
    PriceOverride,
    StockQuantity,
}

#[derive(DeriveIden)]
enum Wishlists {
    Table,
    Id,
    UserId,
    Name,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum WishlistItems {
    Table,
    Id,
    WishlistId,
    ProductId,
    CreatedAt,
}

#[derive(DeriveIden)]
enum Carts {
    Table,
    Id,
    UserId,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum CartItems {
    Table,
    Id,
    CartId,
    ProductId,
    Quantity,
    UnitPriceAtAdd,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Orders {
    Table,
    Id,
    OrderNumber,
    UserId,
    OrderStatus,
    PaymentStatus,
    Subtotal,
    ShippingFee,
    DiscountAmount,
    TotalAmount,
    ShippingAddress,
    CourierName,
    TrackingNumber,
    TrackingUrl,
    CustomerNotes,
    ShippedAt,
    DeliveredAt,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum OrderItems {
    Table,
    Id,
    OrderId,
    ProductId,
    ProductNameSnapshot,
    ProductImageSnapshot,
    Quantity,
    UnitPrice,
    TotalPrice,
    CreatedAt,
}

#[derive(DeriveIden)]
enum Payments {
    Table,
    Id,
    OrderId,
    UserId,
    Gateway,
    GatewayOrderId,
    GatewayPaymentId,
    GatewaySignature,
    PaymentMethod,
    Amount,
    Currency,
    Status,
    FailureReason,
    RawWebhookPayload,
    PaidAt,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Reviews {
    Table,
    Id,
    ProductId,
    UserId,
    OrderId,
    Rating,
    Comment,
    IsVerifiedPurchase,
    IsApproved,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Notifications {
    Table,
    Id,
    UserId,
    AdminId,
    NotificationType,
    Title,
    Message,
    ReferenceId,
    IsRead,
    ReadAt,
    CreatedAt,
}

#[derive(DeriveIden)]
enum Enquiries {
    Table,
    Id,
    UserId,
    ProductId,
    EnquiryType,
    Name,
    Email,
    Phone,
    Subject,
    Message,
    Status,
    AdminReply,
    RepliedBy,
    RepliedAt,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Banners {
    Table,
    Id,
    Title,
    Subtitle,
    ImageVideo,
    DisplayType,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum SiteSettings {
    Table,
    Id,
    SiteName,
    LogoUrl,
    FaviconUrl,
    SupportEmail,
    SupportPhone,
    PrivacyPolicy,
    TermsCondition,
    ReturnRefundPolicy,
    UnderMaintenance,
    MaintenanceMessage,
    SocialLinks,
    UpdatedBy,
    CreatedAt,
    UpdatedAt,
}
