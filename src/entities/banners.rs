use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "banners")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub title: Option<String>,
    pub subtitle: Option<String>,
    pub image_video: String,
    /// Desktop media type: 'image' | 'video'
    pub media_type: String,
    pub thumbnail_url: Option<String>,
    pub mobile_image_video: Option<String>,
    /// Mobile media type: 'image' | 'video'
    pub mobile_media_type: Option<String>,
    pub mobile_thumbnail_url: Option<String>,
    pub redirect_url: Option<String>,
    pub cta_label: Option<String>,
    /// 'permanent' | 'scheduled'
    pub display_type: String,
    pub start_date: Option<DateTimeWithTimeZone>,
    pub end_date: Option<DateTimeWithTimeZone>,
    pub display_order: i32,
    pub is_active: bool,
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: DateTimeWithTimeZone,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelatedEntity)]
pub enum RelatedEntity {}
