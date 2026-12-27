import { z, type ZodNullable, type ZodNumber, type ZodOptional } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Invalid email"),
  password: z.string().min(6, "Min 6 characters"),
});

const optionalPhoneField = z
  .string()
  .trim()
  .max(30, "Phone number must be at most 30 characters")
  .refine((val) => {
    if (!val) return true;
    if (!/^[0-9+\-\s().]+$/.test(val)) return false;
    const digits = val.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15;
  }, "Enter a valid phone number (7–15 digits)")
  .optional()
  .or(z.literal(""));

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Invalid email").max(255),
  phone: optionalPhoneField,
});

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required").max(128),
    new_password: z.string().min(8, "New password must be at least 8 characters").max(128),
    confirm_password: z.string().min(1, "Please confirm your new password").max(128),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    path: ["confirm_password"],
    message: "New passwords do not match",
  })
  .refine((v) => v.new_password !== v.current_password, {
    path: ["new_password"],
    message: "New password must differ from your current password",
  });

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, "Name is required").max(100),
    email: z.string().trim().email("Invalid email").max(255),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password must be at most 128 characters"),
    confirm_password: z.string().min(1, "Please confirm your password").max(128),
  })
  .refine((v) => v.password === v.confirm_password, {
    path: ["confirm_password"],
    message: "Passwords do not match",
  });

/** JSON object string for specifications / variant attributes. */
export const jsonStringSchema = z
  .string()
  .trim()
  .refine((s) => {
    if (!s) return true;
    try {
      const v = JSON.parse(s);
      return v !== null && typeof v === "object" && !Array.isArray(v);
    } catch {
      return false;
    }
  }, 'Must be a JSON object, e.g. {"Color": "Red"}');

/** Optional money/number field whose empty ("" or NaN — cleared number input) counts as "unset". */
const optionalNum = (min = 0.01): ZodOptional<ZodNullable<ZodNumber>> =>
  z.preprocess(
    (v) => (v === "" || v === undefined || (typeof v === "number" && Number.isNaN(v)) ? null : v),
    z.number({ invalid_type_error: "Must be a number" }).min(min).nullable().optional(),
  ) as unknown as ZodOptional<ZodNullable<ZodNumber>>;

export const productSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    description: z.string().trim().min(10).max(5000),
    sku: z.string().trim().min(1).max(64).optional().or(z.literal("")),
    /** Selling price in INR. */
    price: z.number().positive("Selling price must be greater than zero"),
    /** Optional original/list price in INR; must be above the selling price. */
    mrp: optionalNum(0.01),
    stock: z.number().int().nonnegative(),
    image_url: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || val.startsWith("/") || /^https?:\/\/[^\s]+$/i.test(val),
        "Enter a valid http(s) URL or local path (starting with /), or leave blank",
      )
      .optional()
      .nullable(),
    specifications: jsonStringSchema.optional().or(z.literal("")),
    category_id: z.string().min(1, "Choose a category"),
    brand_id: z.string().min(1).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.mrp != null && v.mrp <= v.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mrp"],
        message: "MRP must be greater than the selling price",
      });
    }
  });

export const variantSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(100),
  price_override: optionalNum(0.01),
  stock: z.number().int().nonnegative(),
  attributes: jsonStringSchema.optional().or(z.literal("")),
});

export const couponSchema = z.object({
  code: z.string().trim().min(1).max(50).toUpperCase(),
  discount_type: z.enum(["percent", "fixed"]),
  discount_value: z.number().positive(),
  min_order_amount: optionalNum(0),
  max_uses: z.preprocess(
    (v) => (v === "" || v === undefined || (typeof v === "number" && Number.isNaN(v)) ? null : v),
    z.number({ invalid_type_error: "Must be a number" }).int().positive().nullable().optional(),
  ) as unknown as ZodOptional<ZodNullable<ZodNumber>>,
  is_active: z.boolean(),
});

export const checkoutSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  address_line: z.string().trim().min(5).max(200),
  address_line2: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().max(100).optional().or(z.literal("")),
  postal_code: z.string().trim().min(2).max(20),
  country: z.string().trim().min(2).max(100),
  payment_method: z.enum(["card", "cod"]),
});

export const addressSchema = z.object({
  label: z.string().trim().min(1, "Address label is required").max(50),
  recipient_name: z.string().trim().min(2, "Recipient name must be at least 2 characters").max(100),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  line1: z.string().trim().min(2, "Street address must be at least 2 characters").max(255),
  line2: z.string().trim().max(255).optional().or(z.literal("")),
  city: z.string().trim().min(2, "City must be at least 2 characters").max(100),
  state: z.string().trim().max(100).optional().or(z.literal("")),
  postal_code: z.string().trim().min(2, "Postal code must be at least 2 characters").max(20),
  country: z.string().trim().min(2, "Country must be at least 2 characters").max(100),
  is_default: z.boolean(),
});
