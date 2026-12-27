export type Role = "customer" | "seller" | "admin";

export interface User {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role: Role;
  is_active: boolean;
  status: "active" | "suspended" | "deactivated";
  status_reason?: string | null;
  status_changed_at?: string | null;
  suspended_until?: string | null;
  created_at: string;
  seller_application_id?: string | null;
  seller_application_status?: SellerApplicationStatus | null;
  seller_application_store_name?: string | null;
  seller_application_reason?: string | null;
}

export interface UserDetail extends User {
  order_count: number;
  product_count: number;
  active_listing_count: number;
  application_status?: string | null;
  store_name?: string | null;
}

export type UserListItem = User & {
  suspended_until?: string | null;
};

export type UserStatus = "active" | "suspended" | "deactivated";

export type UserStatusChange = {
  status: UserStatus;
  reason: string;
  suspended_until?: string | null;
};

export type UserRoleChange = {
  role: "customer" | "seller" | "admin";
  reason: string;
};

export type SellerApplicationStatus = "not_applied" | "pending" | "approved" | "rejected";

export interface SellerApplication {
  id: string;
  user_id: string;
  store_name: string;
  business_name?: string | null;
  contact_email: string;
  contact_phone?: string | null;
  address?: string | null;
  tax_identifier?: string | null;
  tax_identifier_masked?: string | null;
  has_document?: boolean;
  document_endpoint?: string | null;
  document_url?: string | null;
  status: SellerApplicationStatus;
  admin_reason?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at?: string | null;
  requested_by_name?: string | null;
}

export type SellerApplicationListItem = SellerApplication;

export interface PaginatedSellerApplications {
  items: SellerApplicationListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginatedOrders {
  items: Order[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginatedUsers {
  items: UserListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface Category {
  id: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  parent_id?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export interface Brand {
  id: string;
  name: string;
  description?: string | null;
  logo_url?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  alt_text?: string | null;
  sort_order: number;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  name: string;
  /** Decimal — serialized as a JSON string by pydantic; APIs normalize to number. */
  price_override?: number | null;
  stock: number;
  /** JSON string of key/value attributes (e.g. {"Size":"L","Color":"Red"}). */
  attributes?: string | null;
  is_active: boolean;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  short_description?: string | null;
  sku?: string | null;
  /**
   * Money contract (all amounts are INR):
   * - `price` is the selling price
   * - `mrp` is the optional original/list price
   * - `discount_percentage` is the derived saving
   * Decimal values are serialized as JSON strings by pydantic; APIs normalize
   * them to numbers.
   */
  price: number;
  mrp?: number | null;
  discount_percentage?: number | null;
  /** Legacy wire field only; never used for display or calculations. */
  discount_price?: number | null;
  stock: number;
  image_url?: string | null;
  /** JSON string of key/value specifications. */
  specifications?: string | null;
  highlights?: string | null;
  category_id: string;
  brand_id?: string | null;
  seller_id: string;
  seller_name?: string | null;
  is_active: boolean;
  created_at: string;
  rating?: number;
  review_count?: number;
  category?: Category | null;
  brand?: Brand | null;
  images: ProductImage[];
  variants: ProductVariant[];
}

export interface CartItem {
  id: string;
  product_id: string;
  variant_id?: string | null;
  product: Product;
  variant?: ProductVariant | null;
  quantity: number;
  unit_price: number;
}

export interface Cart {
  id: string;
  user_id: string;
  items: CartItem[];
  subtotal: number;
  discount_amount: number;
  total: number;
  coupon_code?: string | null;
  item_count: number;
}

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "return_requested"
  | "return_approved"
  | "return_rejected"
  | "return_picked_up"
  | "returned"
  | "refunded";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded" | "partially_refunded";

export type ShipmentStatus =
  | "pending"
  | "processing"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "not_shipped"
  | "return_requested"
  | "return_approved"
  | "return_in_transit"
  | "returned";

export interface OrderItem {
  id: string;
  product_id: string;
  variant_id?: string | null;
  product_name: string;
  variant_name?: string | null;
  variant_sku?: string | null;
  variant_attributes?: string | null;
  quantity: number;
  price: number;
  image_url?: string | null;
}

export interface OrderStatusHistoryEntry {
  from_status?: string | null;
  to_status: string;
  changed_by?: string | null;
  note?: string | null;
  location?: string | null;
  description?: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  user_id: string;
  items: OrderItem[];
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_cost: number;
  total_amount: number;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: string;
  shipping_method: string;
  shipping_address: string;
  shipping_address_snapshot?: string | null;
  tracking_number?: string | null;
  shipment_status: ShipmentStatus;
  expected_delivery_date?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  coupon_id?: string | null;
  status_history: OrderStatusHistoryEntry[];
  created_at: string;
  updated_at?: string | null;
}

export interface SellerOrderItem {
  id: string;
  product_id: string;
  product_name: string;
  variant_name?: string | null;
  variant_sku?: string | null;
  quantity: number;
  price: number;
  image_url?: string | null;
  pickup_address_id?: string | null;
  pickup_address_snapshot?: string | null;
}

export interface SellerOrder {
  id: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  created_at: string;
  updated_at?: string | null;
  shipping_address: string;
  expected_delivery_date?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  tracking_number?: string | null;
  shipment_status: ShipmentStatus;
  customer_name?: string | null;
  pickup_address_id?: string | null;
  pickup_address_snapshot?: string | null;
  items: SellerOrderItem[];
  seller_subtotal: number;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ReviewImage {
  id: string;
  url: string;
  sort_order: number;
}

export interface Review {
  id: string;
  user_id: string;
  user_name: string;
  product_id: string;
  rating: number;
  comment?: string | null;
  is_verified?: boolean;
  moderation_status?: "pending" | "approved" | "rejected";
  moderation_reason?: string | null;
  seller_response?: string | null;
  seller_response_at?: string | null;
  helpful_count?: number;
  images?: ReviewImage[];
  created_at: string;
}

export interface ProductAnswer {
  id: string;
  question_id: string;
  user_id: string;
  user_name: string;
  user_role: "seller" | "admin";
  answer: string;
  status: "approved" | "pending" | "rejected";
  created_at: string;
}

export interface ProductQuestion {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  question: string;
  status: "approved" | "pending" | "rejected";
  created_at: string;
  answers: ProductAnswer[];
}

export type TicketCategory = "order" | "return" | "payment" | "product" | "account" | "general";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";

export interface TicketMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_role: "customer" | "seller" | "admin";
  sender_name?: string | null;
  message: string;
  attachment_url?: string | null;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  user_name?: string | null;
  order_id?: string | null;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  priority: TicketPriority;
  assigned_to?: string | null;
  assigned_agent_name?: string | null;
  created_at: string;
  updated_at: string;
  messages: TicketMessage[];
}

export type CatalogRequestType = "category" | "brand";
export type CatalogRequestStatus = "pending" | "approved" | "rejected";

export interface CatalogRequest {
  id: string;
  request_type: CatalogRequestType;
  name: string;
  description?: string | null;
  status: CatalogRequestStatus;
  requested_by: string;
  requested_by_name?: string | null;
  reviewed_by?: string | null;
  review_note?: string | null;
  created_category_id?: string | null;
  created_brand_id?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface Address {
  id: string;
  label: string;
  recipient_name: string;
  phone?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  postal_code: string;
  country: string;
  is_default: boolean;
  is_active?: boolean;
  created_at?: string;
}

export interface AddressInput {
  label?: string;
  recipient_name: string;
  phone?: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postal_code: string;
  country: string;
  is_default?: boolean;
}

export interface SellerPickupAddress {
  id: string;
  seller_id: string;
  label: string;
  contact_name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  postal_code: string;
  country: string;
  is_default: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string | null;
}

export interface SellerPickupAddressInput {
  label: string;
  contact_name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postal_code: string;
  country: string;
  is_default?: boolean;
}

export interface ShippingMethod {
  code: string;
  name: string;
  /** Decimal-string from the wire; APIs normalize to number. */
  charge: number;
  estimated_days_min: number;
  estimated_days_max: number;
  description: string;
}

/** Backend-authoritative pre-checkout totals (POST /api/orders/quote). */
export interface CheckoutQuote {
  quote_id: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_cost: number;
  total_amount: number;
  shipping_method: string;
  shipping_method_name: string;
  estimated_delivery: string;
  coupon_code?: string | null;
  currency: string;
  expires_at: string;
}

export type PaymentTransactionStatus =
  "pending" | "succeeded" | "failed" | "cancelled" | "refunded" | "partially_refunded";

export interface PaymentTransaction {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  provider: string;
  transaction_id: string;
  status: PaymentTransactionStatus;
  created_at: string;
}

export type RefundStatus = "pending" | "completed" | "failed" | "cancelled";

export interface Refund {
  id: string;
  payment_id: string;
  order_id: string;
  amount: number;
  status: RefundStatus;
  reason?: string | null;
  idempotency_key?: string | null;
  provider_reference?: string | null;
  created_at: string;
}

export type ReturnStatus =
  "requested" | "approved" | "picked_up" | "rejected" | "received" | "completed" | "cancelled";

export interface ReturnItem {
  id: string;
  order_item_id: string;
  quantity: number;
  reason?: string | null;
  created_at?: string;
}

export interface ReturnRequest {
  id: string;
  order_id: string;
  user_id: string;
  status: ReturnStatus;
  reason: string;
  description?: string | null;
  images?: string[];
  admin_note?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  pickup_at?: string | null;
  received_at?: string | null;
  completed_at?: string | null;
  refund_status?: string | null;
  refund_amount?: number | string | null;
  items: ReturnItem[];
  created_at: string;
  updated_at?: string;
}

export interface Coupon {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  /** Decimal — serialized as a JSON string by pydantic; APIs normalize to number. */
  discount_value: number;
  min_order_amount?: number | null;
  max_uses?: number | null;
  used_count: number;
  starts_at?: string | null;
  ends_at?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Inventory {
  id: string;
  product_id: string;
  physical_stock: number;
  reserved_stock: number;
  available_stock: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
  updated_at: string;
}

export interface LowStockItem {
  product_id: string;
  product_name: string;
  inventory: Inventory;
}

export interface WishlistItem {
  id: string;
  product_id: string;
  product: Product;
  created_at: string;
}

export interface Wishlist {
  id: string;
  user_id: string;
  items: WishlistItem[];
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
}

export interface Token {
  access_token: string;
  refresh_token?: string;
  token_type: "bearer";
}

export interface AuthResponse extends AuthTokens {
  user: User;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminStats {
  total_users: number;
  total_orders: number;
  total_products: number;
  /** Decimal — serialized as a JSON string by pydantic (e.g. "1234.50"). */
  revenue: string;
  recent_orders: Order[];
}

export type AnalyticsGranularity = "day" | "week" | "month";

export interface AnalyticsRange {
  start: string;
  end: string;
  granularity: AnalyticsGranularity;
  label: string;
}

/** Human-readable calculation rules shipped with the analytics payload. */
export interface AnalyticsDefinitions {
  gmv: string;
  gross_order_value: string;
  discounts: string;
  refunds: string;
  completed_revenue: string;
  net_completed_sales: string;
  low_stock: string;
}

export interface AnalyticsAccountKpis {
  total_users: number;
  customers: number;
  sellers: number;
  active_sellers: number;
  admins: number;
  deactivated_accounts: number;
  deactivated_customers: number;
  deactivated_sellers: number;
  new_customers: number;
  new_sellers: number;
}

export interface AnalyticsCatalogKpis {
  total_products: number;
  active_products: number;
  disabled_products: number;
  low_stock_products: number;
  out_of_stock_products: number;
}

export interface AnalyticsOrderKpis {
  total: number;
  pending: number;
  confirmed: number;
  processing: number;
  packed: number;
  shipped: number;
  out_for_delivery: number;
  delivered: number;
  cancelled: number;
  returned: number;
  refunded: number;
  return_requests_awaiting_review: number;
}

export interface AnalyticsMoneyKpis {
  gmv: number;
  gross_order_value: number;
  discounts: number;
  refunds: number;
  completed_revenue: number;
  net_completed_sales: number;
  average_order_value: number;
}

export interface AnalyticsOrderTrendPoint {
  period: string;
  label: string;
  orders: number;
  gmv: number;
  gross_order_value: number;
  discounts: number;
  completed_revenue: number;
  refunds: number;
}

export interface AnalyticsStatusSlice {
  status: OrderStatus | string;
  count: number;
}

export interface AnalyticsCategorySales {
  category_id: string;
  category: string;
  units: number;
  orders: number;
  revenue: number;
}

export interface AnalyticsTopProduct {
  product_id: string;
  product_name: string;
  units: number;
  revenue: number;
}

export interface AnalyticsTopSeller {
  seller_id: string;
  seller_name: string;
  units: number;
  orders: number;
  revenue: number;
}

export interface AnalyticsRegistrationTrendPoint {
  period: string;
  label: string;
  customers: number;
  sellers: number;
}

export interface AdminAnalytics {
  range: AnalyticsRange;
  definitions: AnalyticsDefinitions;
  accounts: AnalyticsAccountKpis;
  catalog: AnalyticsCatalogKpis;
  orders: AnalyticsOrderKpis;
  money: AnalyticsMoneyKpis;
  order_trends: AnalyticsOrderTrendPoint[];
  status_distribution: AnalyticsStatusSlice[];
  category_sales: AnalyticsCategorySales[];
  top_products: AnalyticsTopProduct[];
  top_sellers: AnalyticsTopSeller[];
  registration_trends: AnalyticsRegistrationTrendPoint[];
  recent_orders: Order[];
  has_data: boolean;
}

export interface AuditLog {
  id: string;
  actor_id?: string | null;
  actor_email?: string | null;
  action: string;
  entity?: string | null;
  entity_id?: string | null;
  details?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
}
