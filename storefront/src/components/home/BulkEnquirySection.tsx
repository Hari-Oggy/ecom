"use client";

import { useState, type FormEvent } from "react";
import { storefrontApi } from "@/lib/storefrontApi";

export function BulkEnquirySection({
  defaultName = "",
  defaultEmail = "",
}: {
  defaultName?: string;
  defaultEmail?: string;
}) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState("");
  const [enquiryType, setEnquiryType] = useState<"BULK" | "GENERAL" | "PRODUCT">("BULK");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    const res = await storefrontApi.submitEnquiry({
      enquiry_type: enquiryType,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubmitting(false);
    if (res.ok) {
      setFeedback({ kind: "ok", text: res.message });
      setSubject("");
      setMessage("");
    } else {
      setFeedback({ kind: "err", text: res.message });
    }
  };

  return (
    <section
      id="bulk-enquiry"
      className="scroll-mt-20 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16"
    >
      <div className="rounded-[24px] border border-champagne-gold/70 bg-surface-container-low p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start shadow-[var(--shadow-bloom)]">
        <div className="lg:col-span-5 flex flex-col gap-3">
          <span className="self-start rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1 text-xs font-semibold text-primary">
            Bridal &amp; Boutique Desk
          </span>
          <h2 className="font-headline text-3xl sm:text-[34px] sm:leading-[42px] font-semibold text-primary text-balance">
            Curating a Wedding Trousseau or Boutique Line?
          </h2>
          <p className="text-sm sm:text-base leading-6 sm:leading-7 text-on-surface-variant">
            Request custom dye lots, bulk meter cuts, swatch cards, or private bridal styling. Our
            loom desk responds directly inside 24 hours.
          </p>
          <ul className="mt-2 flex flex-col gap-2 text-sm text-foreground">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-champagne-gold" aria-hidden="true" />
              <span>Tiered boutique &amp; wedding trousseau pricing</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-champagne-gold" aria-hidden="true" />
              <span>Exact length &amp; width (<em>Panna</em>) cutting precision</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-champagne-gold" aria-hidden="true" />
              <span>Pan-India insured India Post &amp; courier dispatch</span>
            </li>
          </ul>
        </div>

        <form
          onSubmit={handleSubmit}
          aria-label="Bridal and bulk enquiry form"
          className="lg:col-span-7 rounded-2xl bg-surface-container-lowest border border-outline-variant p-5 sm:p-6 flex flex-col gap-4"
        >
          {feedback && (
            <div
              role={feedback.kind === "ok" ? "status" : "alert"}
              className={`rounded-2xl px-4 py-3 text-sm border ${
                feedback.kind === "ok"
                  ? "bg-success-container border-success/30 text-on-success-container"
                  : "bg-error-container border-error/30 text-on-error-container"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1">
              <label htmlFor="enq-name" className="text-xs font-semibold text-primary">
                Your Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="enq-name"
                name="name"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Nair"
                className="min-h-[44px] rounded-full border border-outline-variant bg-background px-4 py-2.5 text-sm focus:border-primary"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="enq-email" className="text-xs font-semibold text-primary">
                Email Address <span aria-hidden="true">*</span>
              </label>
              <input
                id="enq-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[44px] rounded-full border border-outline-variant bg-background px-4 py-2.5 text-sm focus:border-primary"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="enq-phone" className="text-xs font-semibold text-primary">
                Phone / WhatsApp
              </label>
              <input
                id="enq-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="min-h-[44px] rounded-full border border-outline-variant bg-background px-4 py-2.5 text-sm focus:border-primary"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="enq-type" className="text-xs font-semibold text-primary">
                Enquiry Type
              </label>
              <select
                id="enq-type"
                name="enquiry_type"
                value={enquiryType}
                onChange={(e) => setEnquiryType(e.target.value as "BULK" | "GENERAL" | "PRODUCT")}
                className="min-h-[44px] rounded-full border border-outline-variant bg-background px-4 py-2.5 text-sm focus:border-primary"
              >
                <option value="BULK">Bridal / Bulk Order</option>
                <option value="PRODUCT">Fabric &amp; Cut-Length Query</option>
                <option value="GENERAL">General Boutique Support</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="enq-subject" className="text-xs font-semibold text-primary">
              Subject <span aria-hidden="true">*</span>
            </label>
            <input
              id="enq-subject"
              name="subject"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. 25m Kanchipuram Silk for December Wedding"
              className="min-h-[44px] rounded-full border border-outline-variant bg-background px-4 py-2.5 text-sm focus:border-primary"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="enq-message" className="text-xs font-semibold text-primary">
              Fabric Preferences &amp; Timeline <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="enq-message"
              name="message"
              rows={3}
              required
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share preferred colours, meterage, and delivery city..."
              className="rounded-2xl border border-outline-variant bg-background px-4 py-3 text-sm focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="self-start min-h-[48px] rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-7 py-3 text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {submitting ? "Sending Request..." : "Send Enquiry"}
          </button>
        </form>
      </div>
    </section>
  );
}
