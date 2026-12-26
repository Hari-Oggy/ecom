use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;
use sea_orm::{
    prelude::Decimal, ActiveModelTrait, ColumnTrait, EntityTrait, PaginatorTrait, QueryFilter,
    QueryOrder, Set, TransactionTrait,
};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use crate::{
    dtos::{
        admin_catalog::PaginationDto,
        admin_customers::{
            AddressMutationResponseDto, CustomerAddressDto, CustomerDetailDto,
            CustomerKpiCardDto, CustomerListItemDto, CustomerMutationResponseDto,
            CustomerOrderSummaryDto, CustomerSimpleResponseDto, CustomerStatusDto,
            CustomersListQuery, CustomersListResponseDto, UpsertCustomerAddressDto,
            UpsertCustomerDto,
        },
    },
    entities::{
        orders,
        prelude::{Orders, Payments, UserAddresses, Users},
        user_addresses, users,
    },
    handlers::users::AppState,
    utils::{
        auth_utils::hash_password,
        db_errors::{bad_request, conflict, map_db_error, not_found, ApiErrorResponse},
    },
};

fn decimal_to_f64(value: Decimal) -> f64 {
    value.to_string().parse::<f64>().unwrap_or(0.0)
}

fn format_inr(amount: f64) -> String {
    let is_negative = amount < 0.0;
    let abs_val = amount.abs();
    let formatted = format!("{:.0}", abs_val.round());
    let grouped = if formatted.len() <= 3 {
        formatted
    } else {
        let (rest, last_three) = formatted.split_at(formatted.len() - 3);
        let mut chunks = Vec::new();
        let mut end = rest.len();
        while end > 0 {
            let start = end.saturating_sub(2);
            chunks.push(&rest[start..end]);
            end = start;
        }
        chunks.reverse();
        format!("{},{last_three}", chunks.join(","))
    };
    if is_negative {
        format!("-₹{grouped}")
    } else {
        format!("₹{grouped}")
    }
}

fn address_to_dto(a: user_addresses::Model) -> CustomerAddressDto {
    CustomerAddressDto {
        id: a.id,
        user_id: a.user_id,
        address_line_1: a.address_line_1,
        address_line_2: a.address_line_2,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
        is_default: a.is_default,
        created_at: a.created_at.to_rfc3339(),
        updated_at: a.updated_at.to_rfc3339(),
    }
}

fn auth_provider(u: &users::Model) -> &'static str {
    if u.google_id.is_some() {
        "google"
    } else {
        "email"
    }
}

fn is_valid_email(raw: &str) -> bool {
    let s = raw.trim();
    if s.len() < 5 || s.len() > 254 || s.contains(' ') {
        return false;
    }
    match s.split_once('@') {
        Some((local, domain)) => !local.is_empty() && domain.contains('.') && !domain.ends_with('.'),
        None => false,
    }
}

async fn load_customer_detail(
    db: &sea_orm::DatabaseConnection,
    user_id: Uuid,
) -> Result<CustomerDetailDto, (StatusCode, Json<ApiErrorResponse>)> {
    let u = Users::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "loading customer", false))?
        .ok_or_else(|| not_found("Customer account not found."))?;

    let addresses = UserAddresses::find()
        .filter(user_addresses::Column::UserId.eq(user_id))
        .order_by_desc(user_addresses::Column::IsDefault)
        .order_by_desc(user_addresses::Column::UpdatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading customer addresses", false))?;

    let orders = Orders::find()
        .filter(orders::Column::UserId.eq(user_id))
        .order_by_desc(orders::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading customer orders", false))?;

    let order_count = orders.len();
    let total_spend: f64 = orders
        .iter()
        .filter(|o| o.order_status != "CANCELLED")
        .map(|o| decimal_to_f64(o.total_amount))
        .sum();

    let recent_orders = orders
        .into_iter()
        .take(25)
        .map(|o| {
            let amt = decimal_to_f64(o.total_amount);
            CustomerOrderSummaryDto {
                id: o.id,
                order_number: o.order_number,
                order_status: o.order_status,
                payment_status: o.payment_status,
                total_amount: amt,
                total_display: format_inr(amt),
                courier_name: o.courier_name,
                tracking_number: o.tracking_number,
                created_at: o.created_at.to_rfc3339(),
            }
        })
        .collect();

    Ok(CustomerDetailDto {
        id: u.id,
        username: u.username.clone(),
        email: u.email.clone(),
        phone: u.phone.clone(),
        avatar_url: u.avatar_url.clone(),
        gender: u.gender.clone(),
        role: u.role.clone(),
        auth_provider: auth_provider(&u).to_string(),
        is_active: u.is_active,
        deactivated_at: u.deactivated_at.map(|d| d.to_rfc3339()),
        order_count,
        total_spend,
        total_spend_display: format_inr(total_spend),
        created_at: u.created_at.to_rfc3339(),
        updated_at: u.updated_at.to_rfc3339(),
        addresses: addresses.into_iter().map(address_to_dto).collect(),
        recent_orders,
    })
}

/// GET /api/admin/customers
pub async fn list_customers(
    State(state): State<AppState>,
    Query(query): Query<CustomersListQuery>,
) -> Result<Json<CustomersListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(10).clamp(1, 100);

    let all_users = Users::find()
        .order_by_desc(users::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "listing customers", false))?;

    let all_addresses = UserAddresses::find()
        .order_by_desc(user_addresses::Column::IsDefault)
        .order_by_desc(user_addresses::Column::UpdatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading customer addresses", false))?;

    let all_orders = Orders::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading order aggregates", false))?;

    let mut addr_map: HashMap<Uuid, Vec<user_addresses::Model>> = HashMap::new();
    for a in all_addresses {
        addr_map.entry(a.user_id).or_default().push(a);
    }

    let mut order_count_map: HashMap<Uuid, usize> = HashMap::new();
    let mut spend_map: HashMap<Uuid, f64> = HashMap::new();
    let mut buyers_set: HashSet<Uuid> = HashSet::new();
    let mut total_lifetime_spend = 0.0f64;

    for o in &all_orders {
        *order_count_map.entry(o.user_id).or_default() += 1;
        buyers_set.insert(o.user_id);
        if o.order_status != "CANCELLED" {
            let amt = decimal_to_f64(o.total_amount);
            *spend_map.entry(o.user_id).or_default() += amt;
            total_lifetime_spend += amt;
        }
    }

    // Server-side KPI computation across all customers
    let total_customers = all_users.len();
    let active_customers = all_users.iter().filter(|u| u.is_active).count();
    let google_customers = all_users.iter().filter(|u| u.google_id.is_some()).count();
    let inactive_customers = total_customers.saturating_sub(active_customers);
    let buyers_count = all_users
        .iter()
        .filter(|u| buyers_set.contains(&u.id))
        .count();

    let kpi_cards = vec![
        CustomerKpiCardDto {
            key: "total".to_string(),
            title: "Total Customers".to_string(),
            value: total_customers.to_string(),
            subtitle: format!("{google_customers} Google SSO • {} Email", total_customers.saturating_sub(google_customers)),
            tone: "primary".to_string(),
        },
        CustomerKpiCardDto {
            key: "active".to_string(),
            title: "Active Accounts".to_string(),
            value: active_customers.to_string(),
            subtitle: format!("{inactive_customers} deactivated"),
            tone: if inactive_customers > 0 { "warning".to_string() } else { "positive".to_string() },
        },
        CustomerKpiCardDto {
            key: "buyers".to_string(),
            title: "Repeat & First Buyers".to_string(),
            value: buyers_count.to_string(),
            subtitle: format!("{} with saved orders", all_orders.len()),
            tone: "primary".to_string(),
        },
        CustomerKpiCardDto {
            key: "spend".to_string(),
            title: "Lifetime Spend".to_string(),
            value: format_inr(total_lifetime_spend),
            subtitle: "Excludes cancelled orders".to_string(),
            tone: "positive".to_string(),
        },
    ];

    let search_q = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_ascii_lowercase);
    let provider_f = query
        .auth_provider
        .as_deref()
        .unwrap_or("ALL")
        .to_ascii_lowercase();
    let gender_f = query.gender.as_deref().unwrap_or("ALL").to_ascii_uppercase();
    let status_f = query.status.as_deref().unwrap_or("ALL").to_ascii_uppercase();
    let orders_f = query
        .orders_filter
        .as_deref()
        .unwrap_or("ALL")
        .to_ascii_uppercase();

    let filtered: Vec<CustomerListItemDto> = all_users
        .into_iter()
        .filter_map(|u| {
            let prov = auth_provider(&u);
            if provider_f != "all" && prov != provider_f {
                return None;
            }
            match gender_f.as_str() {
                "ALL" => {}
                "UNSPECIFIED" => {
                    if u.gender.as_deref().is_some_and(|g| !g.trim().is_empty()) {
                        return None;
                    }
                }
                target => {
                    if u.gender.as_deref().map(str::to_ascii_uppercase).as_deref() != Some(target) {
                        return None;
                    }
                }
            }
            match status_f.as_str() {
                "ACTIVE" if !u.is_active => return None,
                "INACTIVE" if u.is_active => return None,
                _ => {}
            }
            let oc = order_count_map.get(&u.id).copied().unwrap_or(0);
            match orders_f.as_str() {
                "HAS_ORDERS" if oc == 0 => return None,
                "NO_ORDERS" if oc > 0 => return None,
                _ => {}
            }
            let addrs = addr_map.remove(&u.id).unwrap_or_default();
            if let Some(ref q) = search_q {
                let addr_text = addrs
                    .iter()
                    .map(|a| format!("{} {} {}", a.city, a.state, a.pincode))
                    .collect::<Vec<_>>()
                    .join(" ");
                let hay = format!(
                    "{} {} {} {}",
                    u.username,
                    u.email,
                    u.phone.as_deref().unwrap_or(""),
                    addr_text
                )
                .to_ascii_lowercase();
                if !hay.contains(q) {
                    return None;
                }
            }
            let address_count = addrs.len();
            let default_address = addrs.into_iter().next().map(address_to_dto);
            let order_count = oc;
            let total_spend = spend_map.get(&u.id).copied().unwrap_or(0.0);
            Some(CustomerListItemDto {
                id: u.id,
                username: u.username.clone(),
                email: u.email.clone(),
                phone: u.phone.clone(),
                avatar_url: u.avatar_url.clone(),
                gender: u.gender.clone(),
                role: u.role.clone(),
                auth_provider: prov.to_string(),
                is_active: u.is_active,
                deactivated_at: u.deactivated_at.map(|d| d.to_rfc3339()),
                default_address,
                address_count,
                order_count,
                total_spend,
                total_spend_display: format_inr(total_spend),
                created_at: u.created_at.to_rfc3339(),
            })
        })
        .collect();

    let total_items = filtered.len() as u64;
    let total_pages = if total_items == 0 {
        1
    } else {
        total_items.div_ceil(limit)
    };
    let clamped_page = page.min(total_pages);
    let offset = (clamped_page.saturating_sub(1)).saturating_mul(limit) as usize;
    let items: Vec<CustomerListItemDto> = filtered
        .into_iter()
        .skip(offset)
        .take(limit as usize)
        .collect();

    Ok(Json(CustomersListResponseDto {
        kpi_cards,
        items,
        pagination: PaginationDto {
            page: clamped_page,
            limit,
            total_items,
            total_pages,
        },
    }))
}

/// GET /api/admin/customers/{id}
pub async fn get_customer_detail(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<CustomerDetailDto>, (StatusCode, Json<ApiErrorResponse>)> {
    Ok(Json(load_customer_detail(&state.db, id).await?))
}

/// POST /api/admin/customers — Unified create / update upsert endpoint
pub async fn upsert_customer(
    State(state): State<AppState>,
    Json(payload): Json<UpsertCustomerDto>,
) -> Result<(StatusCode, Json<CustomerMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let username = payload.username.trim().to_string();
    let email = payload.email.trim().to_ascii_lowercase();
    if username.len() < 2 || username.len() > 80 {
        return Err(bad_request(
            "Username must be between 2 and 80 characters.",
            Some("username"),
        ));
    }
    if !is_valid_email(&email) {
        return Err(bad_request(
            "Enter a valid customer email address.",
            Some("email"),
        ));
    }

    let phone = payload
        .phone
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let gender = payload
        .gender
        .map(|s| s.trim().to_ascii_uppercase())
        .filter(|s| !s.is_empty() && s != "UNSPECIFIED");
    if let Some(ref g) = gender {
        if !matches!(g.as_str(), "FEMALE" | "MALE" | "OTHER") {
            return Err(bad_request(
                "Gender must be FEMALE, MALE, OTHER, or empty.",
                Some("gender"),
            ));
        }
    }

    let password_opt = payload
        .password
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if let Some(ref pw) = password_opt {
        if pw.len() < 6 {
            return Err(bad_request(
                "Password must be at least 6 characters long.",
                Some("password"),
            ));
        }
    }

    let now = Utc::now().into();

    if let Some(id) = payload.id {
        let existing = Users::find_by_id(id)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "loading customer for update", false))?
            .ok_or_else(|| not_found("Customer account not found."))?;

        let mut active: users::ActiveModel = existing.clone().into();
        active.username = Set(username);
        active.email = Set(email);
        active.phone = Set(phone);
        active.gender = Set(gender);
        if let Some(pw) = password_opt {
            let hashed = hash_password(&pw).map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ApiErrorResponse {
                        success: false,
                        code: "PASSWORD_HASH_ERROR",
                        message: "Failed to hash customer password.".to_string(),
                        field: Some("password".to_string()),
                        can_archive: None,
                    }),
                )
            })?;
            active.password = Set(Some(hashed));
        }
        if let Some(is_active) = payload.is_active {
            active.is_active = Set(is_active);
            active.deactivated_at = Set(if is_active { None } else { Some(now) });
        }
        active.updated_at = Set(now);

        active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "updating customer", false))?;

        let detail = load_customer_detail(&state.db, id).await?;
        Ok((
            StatusCode::OK,
            Json(CustomerMutationResponseDto {
                success: true,
                message: "Customer profile updated successfully.".to_string(),
                customer: detail,
            }),
        ))
    } else {
        let hashed_pw = match password_opt {
            Some(pw) => Some(hash_password(&pw).map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ApiErrorResponse {
                        success: false,
                        code: "PASSWORD_HASH_ERROR",
                        message: "Failed to hash customer password.".to_string(),
                        field: Some("password".to_string()),
                        can_archive: None,
                    }),
                )
            })?),
            None => None,
        };

        let new_id = Uuid::new_v4();
        let is_active = payload.is_active.unwrap_or(true);
        let new_user = users::ActiveModel {
            id: Set(new_id),
            username: Set(username),
            email: Set(email),
            password: Set(hashed_pw),
            phone: Set(phone),
            google_id: Set(None),
            avatar_url: Set(None),
            gender: Set(gender),
            role: Set("customer".to_string()),
            is_active: Set(is_active),
            deactivated_at: Set(if is_active { None } else { Some(now) }),
            created_at: Set(now),
            updated_at: Set(now),
        };

        new_user
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "creating customer", false))?;

        let detail = load_customer_detail(&state.db, new_id).await?;
        Ok((
            StatusCode::CREATED,
            Json(CustomerMutationResponseDto {
                success: true,
                message: "Customer account created successfully.".to_string(),
                customer: detail,
            }),
        ))
    }
}

/// POST /api/admin/customers/{id}/status — Soft activate / deactivate customer
pub async fn set_customer_status(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<CustomerStatusDto>,
) -> Result<Json<CustomerMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = Users::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading customer status", false))?
        .ok_or_else(|| not_found("Customer account not found."))?;

    let now = Utc::now().into();
    let mut active: users::ActiveModel = existing.into();
    active.is_active = Set(payload.is_active);
    active.deactivated_at = Set(if payload.is_active { None } else { Some(now) });
    active.updated_at = Set(now);

    active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "updating customer status", false))?;

    let detail = load_customer_detail(&state.db, id).await?;
    Ok(Json(CustomerMutationResponseDto {
        success: true,
        message: if payload.is_active {
            "Customer account reactivated.".to_string()
        } else {
            "Customer account deactivated. Order history is preserved.".to_string()
        },
        customer: detail,
    }))
}

/// DELETE /api/admin/customers/{id}
/// Safe RESTRICT guard: blocks hard-delete when orders or payments exist, suggesting soft deactivation.
pub async fn delete_customer(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<CustomerSimpleResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = Users::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "finding customer", true))?
        .ok_or_else(|| not_found("Customer account not found."))?;

    let order_count = Orders::find()
        .filter(orders::Column::UserId.eq(id))
        .count(&state.db)
        .await
        .map_err(|e| map_db_error(e, "checking customer orders", true))?;

    let payment_count = Payments::find()
        .filter(crate::entities::payments::Column::UserId.eq(id))
        .count(&state.db)
        .await
        .map_err(|e| map_db_error(e, "checking customer payments", true))?;

    if order_count > 0 || payment_count > 0 {
        return Err(conflict(
            format!(
                "Cannot delete '{}' because {} order(s) and {} payment(s) reference this customer. Deactivate the account instead to preserve accounting history.",
                existing.username, order_count, payment_count
            ),
            None,
            Some(true),
        ));
    }

    Users::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "deleting customer", true))?;

    Ok(Json(CustomerSimpleResponseDto {
        success: true,
        message: format!("Customer '{}' deleted permanently.", existing.username),
    }))
}

/// POST /api/admin/customers/addresses — Unified create / update upsert with atomic default swap
pub async fn upsert_customer_address(
    State(state): State<AppState>,
    Json(payload): Json<UpsertCustomerAddressDto>,
) -> Result<(StatusCode, Json<AddressMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let line1 = payload.address_line_1.trim().to_string();
    let line2 = payload
        .address_line_2
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let city = payload.city.trim().to_string();
    let st = payload.state.trim().to_string();
    let pincode = payload.pincode.trim().to_string();

    if line1.is_empty() {
        return Err(bad_request("Address line 1 is required.", Some("address_line_1")));
    }
    if city.is_empty() {
        return Err(bad_request("City is required.", Some("city")));
    }
    if st.is_empty() {
        return Err(bad_request("State is required.", Some("state")));
    }
    if pincode.len() < 4 || pincode.len() > 12 {
        return Err(bad_request("Enter a valid postal/PIN code.", Some("pincode")));
    }

    // Verify customer exists
    let _ = Users::find_by_id(payload.user_id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "verifying customer", false))?
        .ok_or_else(|| not_found("Referenced customer account not found."))?;

    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "starting address transaction", false))?;

    let now = Utc::now().into();
    let existing_count = UserAddresses::find()
        .filter(user_addresses::Column::UserId.eq(payload.user_id))
        .count(&txn)
        .await
        .map_err(|e| map_db_error(e, "counting customer addresses", false))?;

    let should_be_default = payload.is_default.unwrap_or(false) || existing_count == 0;

    if should_be_default {
        use sea_orm::sea_query::Expr;
        UserAddresses::update_many()
            .col_expr(user_addresses::Column::IsDefault, Expr::value(false))
            .filter(user_addresses::Column::UserId.eq(payload.user_id))
            .exec(&txn)
            .await
            .map_err(|e| map_db_error(e, "clearing default address flag", false))?;
    }

    let (status, msg, saved) = if let Some(id) = payload.id {
        let existing = UserAddresses::find_by_id(id)
            .filter(user_addresses::Column::UserId.eq(payload.user_id))
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "loading address", false))?
            .ok_or_else(|| not_found("Address not found for this customer."))?;

        let mut active: user_addresses::ActiveModel = existing.into();
        active.address_line_1 = Set(line1);
        active.address_line_2 = Set(line2);
        active.city = Set(city);
        active.state = Set(st);
        active.pincode = Set(pincode);
        active.is_default = Set(should_be_default);
        active.updated_at = Set(now);

        let updated = active
            .update(&txn)
            .await
            .map_err(|e| map_db_error(e, "updating customer address", false))?;
        (StatusCode::OK, "Address updated successfully.", updated)
    } else {
        let new_addr = user_addresses::ActiveModel {
            id: Set(Uuid::new_v4()),
            user_id: Set(payload.user_id),
            address_line_1: Set(line1),
            address_line_2: Set(line2),
            city: Set(city),
            state: Set(st),
            pincode: Set(pincode),
            is_default: Set(should_be_default),
            created_at: Set(now),
            updated_at: Set(now),
        };
        let inserted = new_addr
            .insert(&txn)
            .await
            .map_err(|e| map_db_error(e, "creating customer address", false))?;
        (StatusCode::CREATED, "Address added successfully.", inserted)
    };

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "committing address transaction", false))?;

    Ok((
        status,
        Json(AddressMutationResponseDto {
            success: true,
            message: msg.to_string(),
            address: address_to_dto(saved),
        }),
    ))
}

/// DELETE /api/admin/customers/addresses/{id}
pub async fn delete_customer_address(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<CustomerSimpleResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "starting address deletion", true))?;

    let existing = UserAddresses::find_by_id(id)
        .one(&txn)
        .await
        .map_err(|e| map_db_error(e, "loading address", true))?
        .ok_or_else(|| not_found("Address not found."))?;

    let was_default = existing.is_default;
    let user_id = existing.user_id;

    UserAddresses::delete_by_id(id)
        .exec(&txn)
        .await
        .map_err(|e| map_db_error(e, "deleting address", true))?;

    // If the default address was removed, promote the most recently updated remaining address
    if was_default {
        if let Some(next_addr) = UserAddresses::find()
            .filter(user_addresses::Column::UserId.eq(user_id))
            .order_by_desc(user_addresses::Column::UpdatedAt)
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "finding replacement default address", true))?
        {
            let mut active: user_addresses::ActiveModel = next_addr.into();
            active.is_default = Set(true);
            active.updated_at = Set(Utc::now().into());
            active
                .update(&txn)
                .await
                .map_err(|e| map_db_error(e, "promoting replacement default address", true))?;
        }
    }

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "committing address deletion", true))?;

    Ok(Json(CustomerSimpleResponseDto {
        success: true,
        message: "Saved address deleted.".to_string(),
    }))
}
