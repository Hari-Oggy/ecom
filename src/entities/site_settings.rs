use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "site_settings")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    pub site_name: String,
    pub store_tagline: Option<String>,
    pub logo_url: Option<String>,
    pub favicon_url: Option<String>,
    pub support_email: Option<String>,
    pub support_phone: Option<String>,
    #[sea_orm(column_type = "Text", nullable)]
    pub privacy_policy: Option<String>,
    #[sea_orm(column_type = "Text", nullable)]
    pub terms_condition: Option<String>,
    #[sea_orm(column_type = "Text", nullable)]
    pub return_refund_policy: Option<String>,
    pub under_maintenance: bool,
    #[sea_orm(column_type = "Text", nullable)]
    pub maintenance_message: Option<String>,
    #[sea_orm(column_type = "JsonBinary", nullable)]
    pub social_links: Option<Json>,
    pub admin_login_headline: Option<String>,
    #[sea_orm(column_type = "Text", nullable)]
    pub admin_login_subtext: Option<String>,
    #[sea_orm(column_type = "JsonBinary", nullable)]
    pub admin_login_media: Option<Json>,
    pub updated_by: Option<i32>,
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: DateTimeWithTimeZone,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::super_admins::Entity",
        from = "Column::UpdatedBy",
        to = "super::super_admins::Column::Id",
        on_delete = "SetNull"
    )]
    SuperAdmins,
}

impl Related<super::super_admins::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::SuperAdmins.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelatedEntity)]
pub enum RelatedEntity {
    #[sea_orm(entity = "super::super_admins::Entity")]
    SuperAdmins,
}
