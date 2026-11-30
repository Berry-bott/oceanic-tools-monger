"use client";

import { useEffect, useState } from "react";
import { StarRatingInput } from "./star-rating-input";
import {
  checkProductReviewEligibility,
  submitProductReview,
  loginStoreCustomer,
  registerStoreCustomer,
  type ReviewEligibility,
} from "@/services/store/store.service";

interface ProductReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: {
    id: string;
    name: string;
    sku: string;
    imageUrl?: string;
  };
  storeSlug?: string;
  onReviewSubmitted?: (review: { rating: number; comment: string | null }) => void;
}

export function ProductReviewModal({
  isOpen,
  onClose,
  product,
  storeSlug = "tools",
  onReviewSubmitted,
}: ProductReviewModalProps) {
  const [eligibility, setEligibility] = useState<ReviewEligibility | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Review Form State
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState("");

  // Customer Auth State (when not signed in)
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Check eligibility on modal open
  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    setLoading(true);
    setErrorMessage("");
    setSuccessMessage("");

    checkProductReviewEligibility(product.id)
      .then((res) => {
        if (!active) return;
        setEligibility(res);
        if (res?.existingReview) {
          setRating(res.existingReview.rating);
          setComment(res.existingReview.comment || "");
        } else {
          setRating(5);
          setComment("");
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err instanceof Error ? err.message : "Could not verify purchase status.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, product.id]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setErrorMessage("");
    try {
      if (authMode === "register") {
        await registerStoreCustomer(
          { name: authName, email: authEmail, phone: authPhone || undefined, password: authPassword },
          storeSlug
        );
        setAuthMode("login");
        setSuccessMessage("Account created! Please sign in with your password to continue.");
      } else {
        await loginStoreCustomer({ email: authEmail, password: authPassword }, storeSlug);
        setAuthPassword("");
        // Re-check review eligibility
        const res = await checkProductReviewEligibility(product.id);
        setEligibility(res);
        if (res?.existingReview) {
          setRating(res.existingReview.rating);
          setComment(res.existingReview.comment || "");
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Customer authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setErrorMessage("Please select a star rating between 1 and 5.");
      return;
    }
    setSubmitting(true);
    setErrorMessage("");
    try {
      await submitProductReview(product.id, { rating, comment });
      setSuccessMessage("Thank you! Your verified review has been published.");
      if (onReviewSubmitted) {
        onReviewSubmitted({ rating, comment: comment.trim() || null });
      }
      setTimeout(() => {
        onClose();
      }, 1600);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-peach-light/80 overflow-hidden text-charcoal flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-peach-light/70 bg-peach-xlight/40 shrink-0">
          <div>
            <h3 className="font-display text-lg font-bold text-charcoal">
              {eligibility?.existingReview ? "Edit Your Review" : "Write a Review"}
            </h3>
            <p className="text-xs text-charcoal-light">Verified Buyer Reviews</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-peach-light/80 text-charcoal-light hover:text-charcoal hover:bg-peach-xlight flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
          {/* Product Snippet Header */}
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-peach-xlight/50 border border-peach-light/60">
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                className="w-12 h-12 rounded-xl object-cover bg-white border border-peach-light/80 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-peach-light/60 flex items-center justify-center text-peach-dark font-bold text-xs shrink-0">
                TOOLS
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h4 className="text-xs sm:text-sm font-bold text-charcoal truncate">{product.name}</h4>
              <p className="text-[11px] font-mono text-charcoal-light mt-0.5">SKU: {product.sku}</p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-peach-dark border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-medium text-charcoal-light">Checking verified purchase eligibility…</p>
            </div>
          ) : successMessage ? (
            <div className="py-8 text-center space-y-3 animate-in fade-in duration-200">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-2xl mx-auto font-bold">
                ✓
              </div>
              <h4 className="font-display text-lg font-bold text-charcoal">Review Submitted</h4>
              <p className="text-sm text-charcoal-light">{successMessage}</p>
            </div>
          ) : !eligibility ? (
            /* CASE 1: Customer Not Signed In */
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50 border border-amber-200/80 p-4 text-xs text-amber-900 flex items-start gap-3">
                <svg className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p>
                  To leave a review, please sign in to your verified customer account. Reviews are reserved for customers who completed a paid purchase of this item.
                </p>
              </div>

              {/* Login / Register Toggle */}
              <div className="flex border-b border-peach-light">
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className={`flex-1 py-2 text-xs font-bold transition-colors border-b-2 ${
                    authMode === "login"
                      ? "border-peach-dark text-peach-dark"
                      : "border-transparent text-charcoal-light hover:text-charcoal"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className={`flex-1 py-2 text-xs font-bold transition-colors border-b-2 ${
                    authMode === "register"
                      ? "border-peach-dark text-peach-dark"
                      : "border-transparent text-charcoal-light hover:text-charcoal"
                  }`}
                >
                  Create Account
                </button>
              </div>

              {errorMessage && (
                <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200 font-medium">
                  {errorMessage}
                </p>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === "register" && (
                  <>
                    <label className="block text-xs font-medium text-charcoal">
                      Full Name
                      <input
                        required
                        type="text"
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="John Doe"
                        className="mt-1 w-full h-10 px-3 text-xs rounded-xl border border-peach-light bg-white focus:outline-none focus:ring-2 focus:ring-peach-dark/30"
                      />
                    </label>
                    <label className="block text-xs font-medium text-charcoal">
                      Phone Number (optional)
                      <input
                        type="tel"
                        value={authPhone}
                        onChange={(e) => setAuthPhone(e.target.value)}
                        placeholder="+234..."
                        className="mt-1 w-full h-10 px-3 text-xs rounded-xl border border-peach-light bg-white focus:outline-none focus:ring-2 focus:ring-peach-dark/30"
                      />
                    </label>
                  </>
                )}
                <label className="block text-xs font-medium text-charcoal">
                  Email Address
                  <input
                    required
                    type="email"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="mt-1 w-full h-10 px-3 text-xs rounded-xl border border-peach-light bg-white focus:outline-none focus:ring-2 focus:ring-peach-dark/30"
                  />
                </label>
                <label className="block text-xs font-medium text-charcoal">
                  Password
                  <input
                    required
                    type="password"
                    minLength={12}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Minimum 12 characters"
                    className="mt-1 w-full h-10 px-3 text-xs rounded-xl border border-peach-light bg-white focus:outline-none focus:ring-2 focus:ring-peach-dark/30"
                  />
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 bg-charcoal hover:bg-peach-dark text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  {authBusy ? "Verifying…" : authMode === "register" ? "Create Account" : "Sign In & Continue"}
                </button>
              </form>
            </div>
          ) : !eligibility.canReview ? (
            /* CASE 2: Customer Signed In but Has NOT Purchased this Product */
            <div className="py-2.5 px-3 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-full bg-peach-xlight text-peach-dark flex items-center justify-center text-lg mx-auto border border-peach-light/80">
                🛡️
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-sm font-bold text-charcoal">
                  Verified Purchases Only
                </h4>
                <p className="text-xs text-charcoal-light leading-relaxed max-w-sm mx-auto">
                  Reviews are reserved for customers who completed a purchase of this equipment.
                  Once you order this item and your payment is recorded, you will be able to rate and review it.
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 bg-peach-dark text-white rounded-xl text-xs font-bold hover:bg-peach-deep transition-colors cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          ) : (
            /* CASE 3: Customer Signed In AND Has Purchased this Product */
            <form onSubmit={handleReviewSubmit} className="space-y-5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs">
                <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">✓</span>
                  Verified Buyer
                </span>
                <span className="text-emerald-700 text-[11px] font-mono">{eligibility.email}</span>
              </div>

              {errorMessage && (
                <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200 font-medium">
                  {errorMessage}
                </p>
              )}

              {/* Clickable Star Rating Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-charcoal">
                  Your Rating
                </label>
                <div className="p-4 rounded-2xl bg-peach-xlight/40 border border-peach-light/70 flex items-center justify-center">
                  <StarRatingInput value={rating} onChange={setRating} size="lg" />
                </div>
              </div>

              {/* Review Comment Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="review-comment" className="font-bold uppercase tracking-wider text-charcoal">
                    Your Review <span className="text-charcoal-light font-normal text-[11px]">(optional)</span>
                  </label>
                  <span className="text-[11px] text-charcoal-light font-mono">
                    {comment.length} / 2,000
                  </span>
                </div>
                <textarea
                  id="review-comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={2000}
                  rows={4}
                  placeholder="Share details on performance, durability, ease of use, or build quality..."
                  className="w-full p-3.5 text-xs rounded-2xl border border-peach-light bg-white focus:outline-none focus:ring-2 focus:ring-peach-dark/30 text-charcoal placeholder:text-charcoal-light/60 resize-y"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-5 py-2.5 text-xs font-bold text-charcoal-light hover:text-charcoal hover:bg-peach-xlight rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-peach-dark hover:bg-peach-deep text-white rounded-xl text-xs font-bold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Saving…" : eligibility.existingReview ? "Update Review" : "Submit Review"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
