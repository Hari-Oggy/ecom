"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { storefrontApi } from "@/lib/storefrontApi";
import type { PublicPoliciesResponse } from "@/types/storefront";
import { BulkEnquirySection } from "@/components/home/BulkEnquirySection";
import { StorefrontShell } from "@/components/shared/StorefrontShell";

type PolicyTab = "privacy" | "terms" | "returns";

export function SupportPoliciesView({
  initialTab = "privacy",
  heading = "Support & Legal Policies",
}: {
  initialTab?: PolicyTab;
  heading?: string;
}) {
  const [tab, setTab] = useState<PolicyTab>(initialTab);
  const [data, setData] = useState<PublicPoliciesResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void storefrontApi.getPolicies().then((d) => {
      if (!active) return;
      setData(d);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeText =
    tab === "privacy"
      ? data?.privacy_policy
      : tab === "terms"
        ? data?.terms_condition
        : data?.return_refund_policy;

  const activeTitle =
    tab === "privacy"
      ? "Privacy Policy"
      : tab === "terms"
        ? "Terms & Conditions"
        : "Return & Refund Policy";

  return (
    <StorefrontShell activeNav="support">
      {({ user }) => (
        <>
          <div className="max-w-5xl mx-auto px-5 sm:px-8 lg:px-12 py-12 flex flex-col gap-8">
            <div className="flex flex-col gap-2">
              <nav aria-label="Breadcrumb" className="text-xs text-on-surface-variant flex items-center gap-2">
                <Link href="/" className="hover:text-primary">Home</Link>
                <span>/</span>
                <span className="text-primary font-medium">{heading}</span>
              </nav>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-primary">
                {heading}
              </h1>
              <p className="text-sm text-on-surface-variant">
                Published live from Lunara Fashion Site Settings.
                {data?.updated_at && (
                  <> Last updated {new Date(data.updated_at).toLocaleDateString("en-IN")}.</>
                )}
              </p>
            </div>

            {/* Direct Contact Cards */}
            {(data?.config.support_email || data?.config.support_phone) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.config.support_email && (
                  <a
                    href={`mailto:${data.config.support_email}`}
                    className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 hover:border-primary transition-colors"
                  >
                    <div className="text-xs font-semibold text-secondary">Email Desk</div>
                    <div className="font-mono text-sm text-primary mt-1">
                      {data.config.support_email}
                    </div>
                  </a>
                )}
                {data.config.support_phone && (
                  <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
                    <div className="text-xs font-semibold text-secondary">Boutique Phone</div>
                    <div className="font-mono text-sm text-primary mt-1">
                      {data.config.support_phone}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Policy Tabs */}
            <div className="flex flex-wrap gap-2" role="tablist">
              {(
                [
                  { id: "privacy", label: "Privacy Policy" },
                  { id: "terms", label: "Terms & Conditions" },
                  { id: "returns", label: "Return & Refund Policy" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`min-h-[40px] rounded-full px-5 py-2 text-xs font-semibold border transition-colors ${
                    tab === item.id
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-lowest text-foreground border-outline-variant hover:border-dusty-rose"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <article className="rounded-[24px] border border-outline-variant bg-surface-container-lowest p-6 sm:p-10 shadow-[var(--shadow-bloom)]">
              <h2 className="font-headline text-2xl font-semibold text-primary mb-4">
                {activeTitle}
              </h2>
              {loading ? (
                <div className="flex flex-col gap-3 animate-pulse">
                  <div className="h-4 w-full rounded bg-surface-container" />
                  <div className="h-4 w-5/6 rounded bg-surface-container" />
                  <div className="h-4 w-2/3 rounded bg-surface-container" />
                </div>
              ) : activeText ? (
                <div className="text-sm sm:text-base leading-7 text-on-surface-variant whitespace-pre-line">
                  {activeText}
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant italic">
                  This policy has not been published yet in the Admin Console Site Settings.
                </p>
              )}
            </article>
          </div>

          <BulkEnquirySection
            defaultName={user?.username ?? ""}
            defaultEmail={user?.email ?? ""}
          />
        </>
      )}
    </StorefrontShell>
  );
}
