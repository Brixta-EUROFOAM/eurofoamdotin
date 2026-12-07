import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/store/JsonLd";
import { money } from "@/lib/catalog";
import { standardMattressOffer } from "@/lib/mattress-pricing";
import { breadcrumbLd } from "@/lib/seo";
import { dimLabel, getSizing } from "@/lib/sizes";
import { siteUrl } from "@/lib/public-url";
import { getStoreData } from "@/lib/store";

const path = "/guides/wakefit-classic-mattress-listing-check";
const title = "Wakefit Classic Mattress: An 8-Inch Queen Listing Check";
const description = "What Wakefit lists for its 72 × 60 × 8-inch Classic mattress, what the return terms say, and how to compare the same size with GADDA Pro in Guwahati.";
const checked = "2026-12-07";
const listing = "https://www.wakefit.co/mattress/orthopaedic-memory-foam-mattress/WOMFM72608";
const terms = "https://www.wakefit.co/terms";
const trial = "https://www.wakefit.co/100-nights-free-trial-on-mattress";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: path },
  openGraph: { type: "article", title, description, url: path, publishedTime: checked },
};

export default async function WakefitListingCheckPage() {
  const { site, products } = await getStoreData();
  const nonce = (await headers()).get("x-nonce") || undefined;
  const pro = products.find((product) => product.slug === "gadda-pro");
  const offer = pro && standardMattressOffer(pro, dimLabel("Queen", 72, 60), "8 inch", getSizing(site).customFee);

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
          mainEntityOfPage: siteUrl(path), datePublished: checked,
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
              <h1 className="g-h1">What’s in this Wakefit Classic 8-inch queen?</h1>
              <p className="g-lede">Wakefit showed ₹14,110 for this 72 × 60 × 8-inch Classic when we checked. Here’s what the listing and return terms tell a Guwahati shopper, and what to check at checkout.</p>
              <p>By GADDA · Listing checked <time dateTime={checked}>7 December 2026</time></p>
              <div className="g-hero-cta">
                <Link className="g-btn g-btn--orange" href="/mattress-check">Send us your mattress listing</Link>
                <a className="g-btn g-btn--ghost" href={listing}>Open the Wakefit listing</a>
              </div>
            </div>
          </header>

          <section className="g-section g-section--tight" aria-labelledby="listing-details">
            <div className="g-wrap g-prose" style={{ maxWidth: 920 }}>
              <h2 id="listing-details">What the listing and return terms say</h2>
              <dl>
                <dt><strong>What’s inside</strong></dt>
                <dd>Wakefit describes memory foam, a zoned pressure layer and a foam support base. We couldn’t verify the thickness or density of each layer from the listing text we reviewed. Ask for both figures in writing for this exact model.</dd>
                <dt><strong>What it costs</strong></dt>
                <dd>₹14,110 was the Classic listing price before bank offers on 7 December. Enter your exact PIN code to confirm delivery and the checkout total. The delivered total for a Guwahati PIN is still unverified.</dd>
                <dt><strong>What happens if you return it</strong></dt>
                <dd>The listing advertises a 100-day trial. Wakefit’s terms say eligible returns within India have free return shipping and generally require the mattress to be in a condition suitable for donation. Check the terms for the exact product and seller.</dd>
              </dl>
              <p>Sources checked <a href={listing}>Wakefit product listing</a>, <a href={terms}>Wakefit terms</a> and <a href={trial}>Wakefit trial details</a>.</p>
            </div>
          </section>

          <section className="g-section g-section--cream" aria-labelledby="same-size">
            <div className="g-wrap">
              <h2 className="g-h2" id="same-size">Compare the same 72 × 60 × 8-inch size</h2>
              <p className="g-lede">GADDA sells mattresses. Here’s how our own Pro compares on the same checks. This review uses the sellers’ published information.</p>
              <div className="g-chart"><table>
                <caption>Wakefit Classic and GADDA Pro in the same size</caption>
                <thead><tr><th scope="col">What to check</th><th scope="col">Wakefit Classic</th><th scope="col">GADDA Pro</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Price</th><td>₹14,110 listed on 7 December 2026. Check the PIN and final total.</td><td>{offer ? <><Link href={offer.href}>{money(offer.price)} at the current catalogue price</Link>, including GST and delivery for an eligible PIN.</> : <>Check <Link href="/mattresses">sizes and current catalogue prices</Link>.</>}</td></tr>
                  <tr><th scope="row">Layers</th><td>Memory foam, a zoned foam layer and a support base.</td><td>{offer ? <Link href={offer.href}>See the layers and specs for the default configuration</Link> : <Link href="/compare">See GADDA model specifications</Link>}.</td></tr>
                  <tr><th scope="row">Returns</th><td>100-day trial advertised for this listing. Check eligibility and condition rules.</td><td><Link href="/policies/trial">100-night trial terms</Link> for eligible standard sizes. Wait at least 30 nights before requesting a trial return.</td></tr>
                </tbody>
              </table></div>
              <p>Measure the inside of your bed before choosing either mattress. A 75 × 60-inch queen is three inches longer. <Link href="/size-guide#queen-size">Compare queen dimensions</Link> or <Link href="/mattresses/guwahati#equal-size-prices">see more same-size prices in Guwahati</Link>.</p>
            </div>
          </section>
          <section className="g-section g-section--tight" aria-labelledby="verdict">
            <div className="g-wrap g-prose" style={{ maxWidth: 920 }}>
              <h2 id="verdict">What we’d do before paying</h2>
              <p>Keep the Wakefit Classic on your shortlist if the 72-inch length fits and its trial conditions work for you. Ask Wakefit for layer thickness and density and confirm the delivered total at your PIN. Compare that answer with the disclosed GADDA construction and exact-size price, then choose the one that suits your budget and preferred feel.</p>
              <Link className="g-btn g-btn--orange" href="/mattress-check">Send your link or screenshot</Link>
            </div>
          </section>
        </article>
      </main>
      <Footer />
    </>
  );
}
