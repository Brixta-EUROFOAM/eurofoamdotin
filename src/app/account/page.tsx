import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { googleSignInAvailable } from "@/lib/workos-customer";
import AccountClient from "@/components/AccountClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const { google } = await searchParams;
  return (
    <>
      <Header />
      <main id="main" className="g-wrap">
        <AccountClient googleEnabled={googleSignInAvailable()} googleFailed={Boolean(google)} />
      </main>
      <Footer />
    </>
  );
}
