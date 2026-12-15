import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CallbackForm from "@/components/store/CallbackForm";
import JsonLd from "@/components/store/JsonLd";
import { realEmail, whatsappLink } from "@/lib/contact";
import { breadcrumbLd } from "@/lib/seo";
import { getStoreData } from "@/lib/store";

const title = "Mattress Listing Check Before You Buy";
const description = "Send GADDA a mattress link or screenshot from any brand. Check the layers, price for your exact size and delivery PIN code, and return terms before you buy.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/mattress-check" },
  openGraph: { images: [{ url: "https://gadda.store/edge-preview/gadda-pro/og-gadda-pro.jpg", alt: "GADDA Pro mattress construction" }},], title: `${title} | GADDA`, description, url: "/mattress-check" },
};

export default async function MattressCheckPage() {
  const { site } = await getStoreData();
  const nonce = (await headers()).get("x-nonce") || undefined;
  const message = "Hi GADDA! Can you check this mattress before I buy?\nListing link or screenshot:\nBed size and mattress thickness:\nDelivery PIN code:";
  const whatsapp = whatsappLink(site.phone, message);
  const email = realEmail(site.email);

  return (
    <>
      <Header />
      <JsonLd nonce={nonce} data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Mattress check", path: "/mattress-check" }])} />
      <main id="main">
        <header className="g-page-head">
          <div className="g-wrap">
            <nav aria-label="Breadcrumb"><ol className="g-crumbs">
              <li><Link href="/">Home</Link></li>
              <li aria-current="page">Mattress check</li>
            </ol></nav>
            <h1 className="g-h1">Send us the mattress link.</h1>
            <p className="g-lede">About to buy a mattress? Send us the listing or a screenshot. Any brand. Tell us the length, width and thickness you want, plus your six-digit delivery PIN code.</p>
            <div className="g-hero-cta">
              {whatsapp ? <a className="g-btn g-btn--orange" href={whatsapp} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a> : null}
              {email ? <a className="g-btn g-btn--ghost" href={`mailto:${email}?subject=Mattress%20listing%20check&body=${encodeURIComponent(message)}`}>Send by email</a> : null}
              <a className={whatsapp || email ? "g-btn g-btn--ghost" : "g-btn g-btn--orange"} href="#send-link">Send a link and request a call</a>
            </div>
            {whatsapp || email ? <p>To send a screenshot, attach it after opening your message.</p> : <p>If you only have a screenshot, request a call and we’ll arrange how to share it.</p>}
          </div>
        </header>
        <section className="g-section" id="send-link" aria-labelledby="checks-title">
          <div className="g-wrap g-split" style={{ alignItems: "start" }}>
            <div className="g-prose">
              <h2 className="g-h2" id="checks-title">What we check before you pay</h2>
              <ol>
                <li><strong>What’s inside.</strong> We read the published layers and tell you what to ask if the seller leaves out a foam density, material or layer thickness.</li>
                <li><strong>What your size costs delivered.</strong> We check the price for your dimensions and PIN code. If the seller only shows the total at checkout, we’ll tell you where to check.</li>
                <li><strong>What happens if you return it.</strong> We check the trial window, return conditions, pickup fees and any size or seller exclusions in the published policy.</li>
              </ol>
              <p>We sell mattresses. We apply the same checks to <Link href="/compare">GADDA Regular, Pro and Ultimate</Link>. If another mattress suits you better, we’ll say so.</p>
              <p>Shopping in Assam or Meghalaya? See <Link href="/mattresses/prices">mattress prices and delivery eligibility</Link>.</p>
              <p><Link href="/guides/wakefit-classic-mattress-listing-check">See a real listing check for the Wakefit Classic 8-inch queen</Link>.</p>
              <p><strong>Buy a mattress. Not bullshit.</strong></p>
            </div>
            <CallbackForm mattressCheck />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
