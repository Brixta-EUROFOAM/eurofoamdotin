import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/store/JsonLd";
import { money } from "@/lib/catalog";
import { checkPin } from "@/lib/delivery";
import { standardMattressOffer } from "@/lib/mattress-pricing";
import { breadcrumbLd } from "@/lib/seo";
import { dimLabel, getSizing } from "@/lib/sizes";
import { siteUrl } from "@/lib/public-url";
import { getStoreData } from "@/lib/store";

const path = "/guides/wakefit-classic-mattress-listing-check";
const title = "Wakefit Classic Mattress: An 8-Inch Queen Listing Check";
const description = "What Wakefit lists for its 72 × 60 × 8-inch Classic mattress, what the return terms say, and how to compare the same size with GADDA Pro.";
const published = "2026-12-07";
const checked = "2026-12-08";
const pin = "781001";
const listing = "https://www.wakefit.co/mattress/orthopaedic-memory-foam-mattress/WOMFM72608";
const terms = "https://www.wakefit.co/terms";
const trial = "https://www.wakefit.co/100-nights-free-trial-on-mattress";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: path },
  openGraph: { images: [{ url: "https://gadda.store/edge-preview/gadda-pro/og-gadda-pro.jpg", alt: "GADDA Pro mattress construction" }},], type: "article", title, description, url: path, publishedTime: published, modifiedTime: checked },
};

export default async function WakefitListingCheckPage() {
  const { site, products } = await getStoreData();
  const nonce = (await headers()).get("x-nonce") || undefined;
  const pro = products.find((product) => product.slug === "gadda-pro");
  const offer = pro && standardMattressOffer(pro, dimLabel("Queen", 72, 60), "8 inch", getSizing(site).customFee);
  const deliveredOffer = offer && checkPin(pin).ok ? offer : undefined;

  return (
    <>
      <Header />
      <JsonLd nonce={nonce} data={[
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Mattress check", path: "/mattress-check" },
          { name: "Wakefit Classic listing check", path },
        ]),
        {
          "@context": "https://schema.org", "@type": "Article", headline: title, description,
          mainEntityOfPage: siteUrl(path), datePublished: published, dateModified: checked,
          author: { "@type": "Organization", "@id": siteUrl("/#organization"), name: "GADDA", url: siteUrl("/") },
        },
      ]} />
      <main id="main">
        <article>
          <header className="g-page-head">
            <div className="g-wrap">
              <nav aria-label="Breadcrumb"><ol className="g-crumbs">
                <li><Link href="/">Home</Link></li>
                <li><Link href="/mattress-check">Mattress check</Link></li>
                <li aria-current="page">Wakefit Classic listing check</li>
              </ol></nav>
              <h1 className="g-h1">Wakefit Classic vs GADDA Pro</h1>
              <p className="g-lede">Same size and thickness: 72 × 60 × 8 inches. Delivery PIN: {pin}.</p>
              <p>By GADDA · Sources checked <time dateTime={checked}>8 December 2026</time></p>
            </div>
          </header>

          <section className="g-section g-section--tight" aria-labelledby="same-size">
            <div className="g-wrap">
              <h2 className="g-h2" id="same-size">Price, layers and returns</h2>
              <p className="g-lede"><strong>Wakefit listed ₹14,110</strong> before bank offers. Its delivered total for {pin} is unverified. {deliveredOffer && <><strong>GADDA Pro is {money(deliveredOffer.price)} delivered</strong> to {pin} in the default configuration, including GST.</>}</p>
              <div className="g-split">
                <div className="g-card-flat g-prose">
                  <h3>Wakefit Classic</h3>
                  <p><strong>What’s inside.</strong> Memory foam, a zoned foam layer and a foam support base. We couldn’t verify individual layer thicknesses or densities.</p>
                  <p><strong>Returns.</strong> The listing advertises a 100-day trial. Wakefit’s terms offer free return shipping for eligible returns in India and generally require the mattress to be in a condition suitable for donation.</p>
                  <p>Sources <a href={listing}>exact Wakefit listing</a>, <a href={terms}>return terms</a> and <a href={trial}>trial details</a>.</p>
                </div>
                <div className="g-card-flat g-prose">
                  <h3>GADDA Pro</h3>
                  {!deliveredOffer && <p><strong>Delivered price.</strong> Check {pin} and the current total on the product page.</p>}
                  <p><strong>What’s inside.</strong> Memory foam, a soft foam transition layer and a 32D high-resilience foam base in the default configuration. Individual layer thicknesses are unpublished.</p>
                  <p><strong>Returns.</strong> The 100-night trial covers eligible standard sizes. Try it for at least 30 nights before requesting a return. GADDA arranges free pickup for eligible trial returns.</p>
                  <p>Sources <Link href={offer?.href ?? "/mattresses/gadda-pro"}>GADDA Pro listing</Link>, <Link href="/policies/shipping">delivery policy</Link> and <Link href="/policies/trial">trial terms</Link>.</p>
                </div>
              </div>
              <p>GADDA sells mattresses. We used the sellers’ published information for this comparison.</p>
            </div>
          </section>
          <section className="g-section g-section--tight" aria-labelledby="verdict">
            <div className="g-wrap g-prose" style={{ maxWidth: 920 }}>
              <h2 id="verdict">What we’d do before paying</h2>
              <p>Ask Wakefit for the exact delivered total and the thickness and density of each layer. Measure the inside of your bed first. A 75 × 60-inch queen is three inches longer. <Link href="/size-guide#queen-size">Compare queen dimensions</Link> or <Link href="/mattresses/prices#equal-size-prices">see more same-size mattress prices</Link>.</p>
              <Link className="g-btn g-btn--orange" href="/mattress-check">Send your link or screenshot</Link>
            </div>
          </section>
        </article>
      </main>
      <Footer />
    </>
  );
}
