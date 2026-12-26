use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "super_admins")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(unique)]
    pub username: String,
    #[sea_orm(unique)]
    pub email: String,
    pub password: String,
    pub phone: Option<String>,
    #[sea_orm(unique)]
    pub google_id: Option<String>,
    pub avatar_url: Option<String>,
    pub last_login_at: Option<DateTimeWithTimeZone>,
    pub session_version: i32,
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: DateTimeWithTimeZone,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(has_many = "super::otp_verifications::Entity")]
    OtpVerifications,
    #[sea_orm(has_many = "super::notifications::Entity")]
    Notifications,
    #[sea_orm(has_many = "super::enquiries::Entity")]
    Enquiries,
    #[sea_orm(has_many = "super::site_settings::Entity")]
    SiteSettings,
}

impl Related<super::otp_verifications::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::OtpVerifications.def()
    }
}

impl Related<super::notifications::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Notifications.def()
    }
}

impl Related<super::enquiries::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Enquiries.def()
    }
}

impl Related<super::site_settings::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::SiteSettings.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelatedEntity)]
pub enum RelatedEntity {
    #[sea_orm(entity = "super::otp_verifications::Entity")]
    OtpVerifications,
    #[sea_orm(entity = "super::notifications::Entity")]
    Notifications,
    #[sea_orm(entity = "super::enquiries::Entity")]
    Enquiries,
    #[sea_orm(entity = "super::site_settings::Entity")]
    SiteSettings,
}
