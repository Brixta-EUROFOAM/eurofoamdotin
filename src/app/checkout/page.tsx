import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CheckoutClient from "@/components/store/CheckoutClient";
import { isEdgeRuntime, edgeDatabaseEnv } from "@/lib/db";
import { BUSINESS } from "@/lib/business";
import { razorpayReady, razorpayTestMode } from "@/lib/razorpay";
import { emailOtpAvailable } from "@/lib/gadda-otp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  const continuityPreview = isEdgeRuntime();
  const continuityLive = continuityPreview && (edgeDatabaseEnv() as { GADDA_EDGE_LIVE_HOST?: string } | undefined)?.GADDA_EDGE_LIVE_HOST === "true";
  return (
    <>
      <Header />
      <main id="main" className="g-wrap">
        <CheckoutClient trialNights={BUSINESS.trialNights} continuityPreview={continuityPreview} continuityLive={continuityLive} onlinePay={!continuityPreview && razorpayReady()} testMode={razorpayTestMode()} emailOtpAvailable={!continuityPreview && emailOtpAvailable()} />
      </main>
      <Footer />
    </>
  );
}
