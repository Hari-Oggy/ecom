use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "otp_verifications")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub user_id: Option<Uuid>,
    pub admin_id: Option<i32>,
    pub email: String,
    pub purpose: String,
    pub otp_hash: Option<String>,
    pub reset_token_hash: Option<String>,
    pub expires_at: DateTimeWithTimeZone,
    pub attempts: i32,
    pub max_attempts: i32,
    pub verified_at: Option<DateTimeWithTimeZone>,
    pub used_at: Option<DateTimeWithTimeZone>,
    pub created_at: DateTimeWithTimeZone,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::users::Entity",
        from = "Column::UserId",
        to = "super::users::Column::Id",
        on_delete = "Cascade"
    )]
    Users,
    #[sea_orm(
        belongs_to = "super::super_admins::Entity",
        from = "Column::AdminId",
        to = "super::super_admins::Column::Id",
        on_delete = "Cascade"
    )]
    SuperAdmins,
}

impl Related<super::users::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Users.def()
    }
}

impl Related<super::super_admins::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::SuperAdmins.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelatedEntity)]
pub enum RelatedEntity {
    #[sea_orm(entity = "super::users::Entity")]
    Users,
    #[sea_orm(entity = "super::super_admins::Entity")]
    SuperAdmins,
}
