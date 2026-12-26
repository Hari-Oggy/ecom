use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "products")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub category_id: Option<Uuid>,
    pub pd_name: String,
    #[sea_orm(unique)]
    pub slug: String,
    pub pd_image: String,
    /// Enum-like string (e.g. 'COTTON', 'SILK', 'LINEN', ...)
    pub fabric_type: Option<String>,
    #[sea_orm(column_type = "Text", nullable)]
    pub product_detail: Option<String>,
    #[sea_orm(column_type = "Decimal(Some((10, 2)))")]
    pub mrp: Decimal,
    #[sea_orm(column_type = "Decimal(Some((10, 2)))")]
    pub sale_price: Decimal,
    #[sea_orm(column_type = "Decimal(Some((8, 2)))", nullable)]
    pub default_length_value: Option<Decimal>,
    pub default_length_unit: Option<String>,
    #[sea_orm(column_type = "Decimal(Some((8, 2)))", nullable)]
    pub default_width_value: Option<Decimal>,
    pub default_width_unit: Option<String>,
    pub is_active: bool,
    pub archived_at: Option<DateTimeWithTimeZone>,
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: DateTimeWithTimeZone,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::product_categories::Entity",
        from = "Column::CategoryId",
        to = "super::product_categories::Column::Id",
        on_delete = "SetNull"
    )]
    ProductCategories,
    #[sea_orm(has_many = "super::product_media::Entity")]
    ProductMedia,
    #[sea_orm(has_many = "super::product_variants::Entity")]
    ProductVariants,
    #[sea_orm(has_many = "super::wishlist_items::Entity")]
    WishlistItems,
    #[sea_orm(has_many = "super::cart_items::Entity")]
    CartItems,
    #[sea_orm(has_many = "super::order_items::Entity")]
    OrderItems,
    #[sea_orm(has_many = "super::reviews::Entity")]
    Reviews,
    #[sea_orm(has_many = "super::enquiries::Entity")]
    Enquiries,
}

impl Related<super::product_categories::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::ProductCategories.def()
    }
}

impl Related<super::product_media::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::ProductMedia.def()
    }
}

impl Related<super::product_variants::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::ProductVariants.def()
    }
}

impl Related<super::wishlist_items::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::WishlistItems.def()
    }
}

impl Related<super::cart_items::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::CartItems.def()
    }
}

impl Related<super::order_items::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::OrderItems.def()
    }
}

impl Related<super::reviews::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Reviews.def()
    }
}

impl Related<super::enquiries::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Enquiries.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelatedEntity)]
pub enum RelatedEntity {
    #[sea_orm(entity = "super::product_categories::Entity")]
    ProductCategories,
    #[sea_orm(entity = "super::product_media::Entity")]
    ProductMedia,
    #[sea_orm(entity = "super::product_variants::Entity")]
    ProductVariants,
    #[sea_orm(entity = "super::wishlist_items::Entity")]
    WishlistItems,
    #[sea_orm(entity = "super::cart_items::Entity")]
    CartItems,
    #[sea_orm(entity = "super::order_items::Entity")]
    OrderItems,
    #[sea_orm(entity = "super::reviews::Entity")]
    Reviews,
    #[sea_orm(entity = "super::enquiries::Entity")]
    Enquiries,
}
