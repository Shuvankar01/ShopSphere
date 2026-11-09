import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Store, UserRoundCheck, Mail, Phone, Home, Building2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sellerApplicationApi } from "@/lib/api/seller_application";
import type { SellerApplication } from "@/lib/types";

export const Route = createFileRoute("/seller/apply")({
  component: SellerApply,
});

function SellerApply() {
  const navigate = useNavigate();
  const [storeName, setStoreName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");

  const existing = useQuery({
    queryKey: ["my-seller-application"],
    queryFn: () => sellerApplicationApi.getMy(),
    retry: false,
  });

  const submit = useMutation({
    mutationFn: () =>
      sellerApplicationApi.submit({
        store_name: storeName.trim(),
        business_name: businessName.trim() || null,
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim() || null,
        address: address.trim() || null,
      }),
    onSuccess: () => {
      toast.success("Seller application submitted — it will be reviewed by an admin.");
      navigate({ to: "/dashboard" });
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || "Failed to submit application");
    },
  });

  // If already has an application, show its status instead of the form.
  if (existing.data) {
    const app = existing.data as SellerApplication;
    return (
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-2 mb-6">
          <Button variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
            <ArrowLeft className="h-4 w-4" /> Back to dashboard
          </Button>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-8">
          <div className="flex items-center gap-3 mb-4">
            <Store className="h-6 w-6 text-accent" />
            <h2 className="font-display text-2xl font-semibold">Your Seller Application</h2>
          </div>
          <div className="space-y-4">
            <div>
              <Label>Store name</Label>
              <p className="font-medium">{app.store_name}</p>
            </div>
            {app.business_name && (
              <div>
                <Label>Business name</Label>
                <p className="text-muted-foreground">{app.business_name}</p>
              </div>
            )}
            <div>
              <Label>Contact email</Label>
              <p className="text-muted-foreground">{app.contact_email}</p>
            </div>
            {app.contact_phone && (
              <div>
                <Label>Contact phone</Label>
                <p className="text-muted-foreground">{app.contact_phone}</p>
              </div>
            )}
            {app.address && (
              <div>
                <Label>Address</Label>
                <p className="text-muted-foreground">{app.address}</p>
              </div>
            )}
          </div>
          <div className="mt-6 pt-6 border-t border-border/60">
            <Label>Application status</Label>
            <div className="mt-2 flex items-center gap-2">
              {app.status === "pending" ? (
                <>
                  <Badge variant="outline">Pending review</Badge>
                  <p className="text-sm text-muted-foreground">
                    An administrator will review your application and notify you of the outcome.
                  </p>
                </>
              ) : app.status === "approved" ? (
                <>
                  <Badge className="bg-accent/15 text-accent-foreground">Approved</Badge>
                  <p className="text-sm text-muted-foreground">
                    Congratulations! Your seller account is active. You can now list products.
                  </p>
                </>
              ) : (
                <>
                  <Badge variant="destructive">Rejected</Badge>
                  <p className="text-sm text-muted-foreground">
                    {app.admin_reason
                      ? `Reason: ${app.admin_reason}`
                      : "Your application was not approved."}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" asChild>
          <a onClick={() => navigate({ to: "/dashboard" })}>
            <ArrowLeft className="h-4 w-4" /> Back to dashboard
          </a>
        </Button>
      </div>
      <div className="rounded-2xl border border-border/60 bg-card p-8">
        <div className="flex items-center gap-3 mb-6">
          <Building2 className="h-6 w-6 text-accent" />
          <h2 className="font-display text-2xl font-semibold">Apply to Sell</h2>
        </div>
        <p className="mb-6 text-muted-foreground">
          Submit your store details for admin review. Once approved, your account will be activated
          as a seller and you can begin listing products.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
          className="space-y-5"
        >
          <div>
            <Label>
              Store name <span className="text-destructive">*</span>
            </Label>
            <Input
              placeholder="e.g. Alice’s Handmade Shop"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Business name (optional)</Label>
            <Input
              placeholder="e.g. Alice Corp LLC"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </div>
          <div>
            <Label>
              Contact email <span className="text-destructive">*</span>
            </Label>
            <Input
              type="email"
              placeholder="you@yourbusiness.com"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Contact phone (optional)</Label>
            <Input
              placeholder="+1 (555) 000-0000"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </div>
          <div>
            <Label>Address (optional)</Label>
            <Textarea
              placeholder="Street address, city, postal code"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-32"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Submitting this application creates a pending review request. An administrator will
            approve or reject it, and you will be notified in-app. You may not become a seller by
            any other means.
          </p>
          <Button type="submit" disabled={submit.isPending} className="w-full">
            {submit.isPending ? "Submitting…" : "Submit Application"}
          </Button>
        </form>
      </div>
    </div>
  );
}
