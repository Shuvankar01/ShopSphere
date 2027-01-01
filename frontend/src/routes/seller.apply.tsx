import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  ShieldCheck,
  Store,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth/AuthContext";
import { sellerApplicationApi } from "@/lib/api/seller_application";
import type { SellerApplication } from "@/lib/types";

export const Route = createFileRoute("/seller/apply")({
  component: SellerApply,
});

function SellerApply() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, setSession, refresh } = useAuth();

  // New-applicant credential fields (shown only when logged out)
  const [fullName, setFullName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Store & KYC details
  const [storeName, setStoreName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [contactEmail, setContactEmail] = useState(user?.email ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");
  const [taxIdentifier, setTaxIdentifier] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentRef, setDocumentRef] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [reapplying, setReapplying] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<SellerApplication | null>(null);
  const [docPreviewUrl, setDocPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [user?.email, contactEmail]);

  useEffect(() => {
    return () => {
      if (docPreviewUrl) URL.revokeObjectURL(docPreviewUrl);
    };
  }, [docPreviewUrl]);

  const existing = useQuery({
    queryKey: ["my-seller-application", user?.id],
    queryFn: () => sellerApplicationApi.getMy(),
    enabled: !!user,
    retry: false,
  });

  const handleViewOwnDocument = async (appId: string) => {
    try {
      const blob = await sellerApplicationApi.fetchDocumentBlob(appId);
      if (docPreviewUrl) URL.revokeObjectURL(docPreviewUrl);
      const url = URL.createObjectURL(blob);
      setDocPreviewUrl(url);
    } catch (e) {
      toast.error((e as Error).message || "Could not load verification document");
    }
  };

  const handleDocSelection = async (file: File) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      toast.error("Only JPEG, PNG, or WebP document photos are supported");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Document must be under 5 MB");
      return;
    }

    if (user) {
      // Authenticated customer uploads immediately to private non-public KYC storage.
      try {
        setIsUploading(true);
        const ref = await sellerApplicationApi.uploadDocument(file);
        setDocumentFile(file);
        setDocumentRef(ref);
        toast.success("Verification document uploaded privately");
      } catch (e) {
        toast.error((e as Error).message || "Failed to upload document");
      } finally {
        setIsUploading(false);
      }
    } else {
      // New applicant attaches the file directly in the atomic /onboard multipart request.
      setDocumentFile(file);
      setDocumentRef(null);
    }
  };

  const submit = useMutation({
    mutationFn: async () => {
      if (!storeName.trim() || storeName.trim().length < 2) {
        throw new Error("Store name must be at least 2 characters");
      }
      if (!contactEmail.trim()) {
        throw new Error("Contact email is required");
      }

      if (!user) {
        // New unauthenticated applicant: validate credentials before sending.
        if (fullName.trim().length < 2) {
          throw new Error("Full name must be at least 2 characters");
        }
        if (!accountEmail.trim()) {
          throw new Error("Account email address is required");
        }
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters");
        }
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match");
        }

        const formData = new FormData();
        formData.append("full_name", fullName.trim());
        formData.append("email", accountEmail.trim().toLowerCase());
        formData.append("password", password);
        formData.append("confirm_password", confirmPassword);
        formData.append("store_name", storeName.trim());
        formData.append("contact_email", contactEmail.trim().toLowerCase());
        if (businessName.trim()) formData.append("business_name", businessName.trim());
        if (contactPhone.trim()) formData.append("contact_phone", contactPhone.trim());
        if (address.trim()) formData.append("address", address.trim());
        if (taxIdentifier.trim()) formData.append("tax_identifier", taxIdentifier.trim());
        if (documentFile) formData.append("document", documentFile);

        const res = await sellerApplicationApi.onboard(formData);
        setSession(res.access_token, res.refresh_token, res.user);
        return res.application;
      }

      // Existing authenticated customer: submit linked to current account (no duplicate user).
      const app = await sellerApplicationApi.submit({
        store_name: storeName.trim(),
        business_name: businessName.trim() || null,
        contact_email: contactEmail.trim().toLowerCase(),
        contact_phone: contactPhone.trim() || null,
        address: address.trim() || null,
        tax_identifier: taxIdentifier.trim() || null,
        document_url: documentRef || null,
      });
      await refresh();
      return app;
    },
    onSuccess: (app) => {
      setSubmittedApp(app);
      setReapplying(false);
      queryClient.invalidateQueries({ queryKey: ["my-seller-application"] });
      toast.success("Application submitted for administrator review");
    },
    onError: (e: Error) => {
      toast.error(e.message || "Failed to submit application");
    },
  });

  // Confirmation card immediately after submission
  if (submittedApp) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 py-10">
          <div className="rounded-2xl border border-emerald-500/30 bg-card p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold">Application Submitted!</h1>
                <p className="text-xs text-muted-foreground font-mono">
                  Reference ID: {submittedApp.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              Your store details have been submitted successfully and are awaiting administrative
              review. You will be able to access your Seller Dashboard after an administrator
              approves your application.
            </p>

            <dl className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-border/60 bg-muted/20 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Store Name</dt>
                <dd className="mt-0.5 font-semibold text-foreground">{submittedApp.store_name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="mt-0.5">
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  >
                    PENDING
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Contact Email</dt>
                <dd className="mt-0.5 font-medium text-foreground">{submittedApp.contact_email}</dd>
              </div>
              {submittedApp.tax_identifier_masked && (
                <div>
                  <dt className="text-muted-foreground">Tax Identifier</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {submittedApp.tax_identifier_masked}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="min-h-[44px]">
                <Link to="/dashboard">Go to Account Dashboard</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-[44px]">
                <Link to="/">Continue Shopping</Link>
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // Existing application status view (unless user clicked reapply on a rejected app)
  const existingApp = existing.data;
  if (user && existingApp && !reapplying) {
    const isPending = existingApp.status === "pending";
    const isApproved = existingApp.status === "approved";

    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 py-8">
          <div className="mb-6">
            <Button variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to dashboard
            </Button>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card p-6 sm:p-8 shadow-sm">
            <div className="mb-4 flex items-center gap-3">
              <Store className="h-6 w-6 text-primary" />
              <h1 className="font-display text-2xl font-semibold">Your Seller Application</h1>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <Label className="text-xs text-muted-foreground">Reference ID</Label>
                <p className="font-mono text-xs text-foreground">
                  {existingApp.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Store name</Label>
                <p className="font-medium text-foreground">{existingApp.store_name}</p>
              </div>
              {existingApp.business_name && (
                <div>
                  <Label className="text-xs text-muted-foreground">Registered business name</Label>
                  <p className="text-foreground">{existingApp.business_name}</p>
                </div>
              )}
              <div>
                <Label className="text-xs text-muted-foreground">Contact email</Label>
                <p className="text-foreground">{existingApp.contact_email}</p>
              </div>
              {existingApp.contact_phone && (
                <div>
                  <Label className="text-xs text-muted-foreground">Contact phone</Label>
                  <p className="text-foreground">{existingApp.contact_phone}</p>
                </div>
              )}
              {existingApp.address && (
                <div>
                  <Label className="text-xs text-muted-foreground">
                    Operating business address
                  </Label>
                  <p className="text-foreground">{existingApp.address}</p>
                </div>
              )}
              {existingApp.tax_identifier_masked && (
                <div>
                  <Label className="text-xs text-muted-foreground">
                    Tax Identifier (PAN/GSTIN)
                  </Label>
                  <p className="w-fit rounded bg-muted/40 px-2 py-1 font-mono text-xs text-foreground">
                    {existingApp.tax_identifier_masked}
                  </p>
                </div>
              )}
              {existingApp.has_document && (
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Verification Document</Label>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Stored privately for manual review</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1 text-xs"
                      onClick={() => handleViewOwnDocument(existingApp.id)}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Preview Document
                    </Button>
                  </div>
                  {docPreviewUrl && (
                    <img
                      src={docPreviewUrl}
                      alt="Uploaded KYC verification document"
                      className="mt-2 max-h-64 rounded-lg border border-border object-contain bg-muted/20"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-border/60 pt-6">
              <Label className="text-xs text-muted-foreground">Application status</Label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {isPending ? (
                  <>
                    <Badge
                      variant="outline"
                      className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                    >
                      <Clock className="h-3 w-3" /> PENDING REVIEW
                    </Badge>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Your seller application is under review. You can access your Seller Dashboard
                      once an administrator approves your account.
                    </p>
                  </>
                ) : isApproved ? (
                  <>
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      APPROVED
                    </Badge>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Your seller account is active. You can now manage your store in the Seller
                      Dashboard.
                    </p>
                    <Button asChild size="sm" className="mt-2">
                      <Link to="/seller/dashboard">Open Seller Dashboard</Link>
                    </Button>
                  </>
                ) : (
                  <div className="w-full space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="destructive" className="gap-1">
                        <AlertTriangle className="h-3 w-3" /> REJECTED
                      </Badge>
                      <span className="text-xs sm:text-sm text-muted-foreground">
                        {existingApp.admin_reason
                          ? `Reason: ${existingApp.admin_reason}`
                          : "Your application was not approved."}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setStoreName(existingApp.store_name);
                          setBusinessName(existingApp.business_name ?? "");
                          setContactEmail(existingApp.contact_email);
                          setContactPhone(existingApp.contact_phone ?? "");
                          setAddress(existingApp.address ?? "");
                          setReapplying(true);
                        }}
                      >
                        Revise &amp; Reapply
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <Link to="/support/tickets">Contact Support</Link>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // Admin cannot submit seller applications
  if (user?.role === "admin") {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl px-4 py-12 text-center">
          <h1 className="font-display text-2xl font-semibold">Seller Application Unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Administrator accounts review seller applications in the Control Center and cannot apply
            as sellers.
          </p>
          <Button asChild className="mt-6">
            <Link to="/control-center/seller-applications">Review Applications</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
        <div className="mb-6 flex items-center justify-between gap-2">
          <Button variant="outline" onClick={() => navigate({ to: user ? "/dashboard" : "/" })}>
            <ArrowLeft className="mr-1.5 h-4 w-4" /> {user ? "Back to dashboard" : "Back to store"}
          </Button>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card p-6 sm:p-8 shadow-sm">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold">Become a ShopSphere Seller</h1>
              <p className="text-xs text-muted-foreground">
                Dedicated merchant onboarding with manual administrator review
              </p>
            </div>
          </div>

          <p className="mb-6 text-xs sm:text-sm leading-relaxed text-muted-foreground">
            Submit your store details and business verification information for review. Seller
            Dashboard and publishing permissions are activated only after an administrator approves
            your application.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit.mutate();
            }}
            className="space-y-6 text-sm"
            noValidate
          >
            {/* Account credentials — ONLY for new applicants */}
            {!user ? (
              <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    1. Account Credentials
                  </h2>
                  <Link
                    to="/login"
                    search={{ redirect: "/seller/apply" }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Already registered? Sign in
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="apply-full-name" className="text-xs">
                      Full name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="apply-full-name"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="apply-account-email" className="text-xs">
                      Account email <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="apply-account-email"
                      type="email"
                      autoComplete="email"
                      value={accountEmail}
                      onChange={(e) => {
                        setAccountEmail(e.target.value);
                        if (!contactEmail) setContactEmail(e.target.value);
                      }}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="apply-password" className="text-xs">
                      Password <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Input
                        id="apply-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        className="pr-10"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="apply-confirm-password" className="text-xs">
                      Confirm password <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Input
                        id="apply-confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        className="pr-10"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        aria-label={
                          showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                        }
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <span className="font-semibold text-foreground">
                    Applying with your existing account ({user.email})
                  </span>
                  <p className="mt-0.5 text-muted-foreground">
                    No duplicate account will be created. Your existing credentials and shopping
                    history remain intact.
                  </p>
                </div>
              </div>
            )}

            {/* Store details */}
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                {user ? "Store Details" : "2. Store Details"}
              </h2>
              <div>
                <Label htmlFor="apply-store-name" className="text-xs">
                  Store name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="apply-store-name"
                  placeholder="e.g. Northern Woodcrafts"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="apply-business-name" className="text-xs">
                  Registered Business Name (optional)
                </Label>
                <Input
                  id="apply-business-name"
                  placeholder="e.g. Northern Woodcrafts Enterprises LLP"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="apply-contact-email" className="text-xs">
                    Contact email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="apply-contact-email"
                    type="email"
                    placeholder="seller@business.com"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="apply-contact-phone" className="text-xs">
                    Contact phone (optional)
                  </Label>
                  <Input
                    id="apply-contact-phone"
                    placeholder="+91 98765 43210"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="apply-address" className="text-xs">
                  Operating Business Address
                </Label>
                <Textarea
                  id="apply-address"
                  placeholder="Street address, city, state, postal code"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={2}
                />
              </div>
            </div>

            {/* KYC */}
            <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>Business Verification &amp; KYC (Private Storage · Manual Review)</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Tax numbers are masked on ordinary displays. Verification document photos are stored
                in private non-public storage accessible only to you and authorized administrators.
              </p>
              <div>
                <Label htmlFor="apply-tax-id" className="text-xs">
                  Tax Identifier (PAN or GSTIN)
                </Label>
                <Input
                  id="apply-tax-id"
                  placeholder="e.g. ABCDE1234F or 27AABCU9603R1ZM"
                  value={taxIdentifier}
                  onChange={(e) => setTaxIdentifier(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Verification Document Photo (Optional)</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleDocSelection(file);
                  }}
                />
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5 text-xs"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {isUploading
                      ? "Uploading..."
                      : documentFile
                        ? "Replace Document"
                        : "Upload Document (PNG, JPG, WebP)"}
                  </Button>
                  {documentFile && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {documentFile.name}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Notice: Submitting creates a <strong>PENDING</strong> application in the administrator
              review queue. Sellers cannot self-approve, and dashboard access remains restricted
              until approval.
            </p>
            <Button
              type="submit"
              disabled={submit.isPending || isUploading}
              className="w-full min-h-[44px]"
            >
              {submit.isPending ? "Submitting Application..." : "Submit Application for Review"}
            </Button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
